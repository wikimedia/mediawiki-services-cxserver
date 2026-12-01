# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "ijson",
#   "lxml",
#   "cssselect"
# ]
# ///

import gzip
import ijson
from lxml import html
import sqlite3
from pathlib import Path
from collections import Counter
from multiprocessing import Pool
import re
import traceback
import sys

HEADER_END = re.compile(r"</h[2-4]")
# Longer titles are extraction errors, for example template markup in the header.
MAX_TITLE_LENGTH = 255


def get_header(content):
    # h2, h3, h4 tags are matched. Do a cheap substring test before the regex.
    if not content or '</h' not in content or not HEADER_END.search(content):
        return None
    # Parse and build the document from HTML
    doc = html.fromstring(content)
    # Extract the text value from section header html.
    # Remove empty headers and duplicate headers.
    titles = {element.xpath("string()").strip()
              for element in doc.cssselect('h2, h3, h4')} - {''}
    # Use the title only if there is exactly one header. If there are more headers,
    # the content has more than one section. A joined title such as
    # "ReferenciasEnlaces externos" is not a correct title.
    return titles.pop() if len(titles) == 1 else None


def parse_file(path):
    titles = Counter()
    try:
        with gzip.open(path, 'rb') as file:
            for item in ijson.items(file, 'item'):
                source_header = get_header((item.get('source') or {}).get('content'))
                if not source_header or len(source_header) > MAX_TITLE_LENGTH:
                    continue
                target_header = get_header((item.get('target') or {}).get('content'))
                # If both source and target headers are same, don't add.
                if (target_header and len(target_header) <= MAX_TITLE_LENGTH
                        and target_header != source_header):
                    titles[(item['sourceLanguage'], item['targetLanguage'],
                            source_header, target_header)] += 1
    except (ijson.JSONError, EOFError, OSError):
        traceback.print_exc(file=sys.stderr)
        print('Invalid file %s' % (path.name), file=sys.stderr)
    return path.name, titles


def write_database(titles):
    connection = sqlite3.connect('section-titles.db')
    connection.execute('DROP TABLE IF EXISTS titles')
    connection.execute("""
            CREATE TABLE titles
            (source_language TEXT,
            target_language TEXT,
            source_title TEXT,
            target_title TEXT,
            frequency INTEGER)
        """)
    connection.executemany(
        'INSERT INTO titles VALUES(?,?,?,?,?)',
        ((*key, frequency) for key, frequency in titles.items()))
    # Create the index after the inserts. This is faster than updating it for each row.
    connection.execute("""
        CREATE INDEX title_source_target
        ON titles (source_language, target_language);
        """)
    connection.commit()
    connection.close()


def main():
    folder = "dumps.wikimedia.org/other/contenttranslation"
    # Recursively find the files matching the pattern.
    # Start with the largest files, so that one large file does not run alone at the end.
    paths = sorted(Path(folder).rglob('cx-corpora.*.html.json.gz'),
                   key=lambda path: path.stat().st_size, reverse=True)
    titles = Counter()
    with Pool() as pool:
        for name, file_titles in pool.imap_unordered(parse_file, paths):
            print('Read %s: %d items' % (name, file_titles.total()))
            titles.update(file_titles)

    write_database(titles)
    print('Inserted %d rows from %d items' % (len(titles), titles.total()))


if __name__ == '__main__':
    main()
