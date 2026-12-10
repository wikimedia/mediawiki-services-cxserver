import { describe, it } from 'node:test';
import TemplateParameterMapper from '../../../lib/adaptation/TemplateParameterMapper.js';
import { deepEqual } from '../utils/assert.js';

const test = {
	sourceParams: {
		0: { wt: 'FirstValue' },
		srcName: { wt: 'NameValue' },
		firstname: { wt: 'FirstNameValue' },
		'namewithatailingspace ': { wt: 'SomeValue' },
		author: { wt: 'AuthorName' },
		'author-link1': { wt: 'author-link1-value' },
		datum: { wt: '25/12/2018' }
	},
	sourceTemplateData: {
		maps: {
			citoid: {
				date: 'Datum'
			}
		},
		params: {
			name: {
				aliases: [ 'srcName' ]
			},
			firstname: { aliases: [ 'first-name' ] },
			'namewithatailingspace ': {},
			author: { aliases: [ 'writer' ] },
			'author-link1': { aliases: [ 'authorlink' ] },
			datum: {},
			titel: {}
		}
	},
	targetTemplateData: {
		maps: {
			citoid: {
				edition: 'edition',
				publicationTitle: 'title'
			}
		},
		params: {
			título: {
				aliases: [ 'Name', 'nombre' ]
			},
			'primero-título': {
				aliases: [ 'First_Name', 'naciente' ]
			},
			// eslint-disable-next-line camelcase
			name_with_a_tailing_space: {},
			escritor: {
				aliases: [ 'Writer' ]
			},
			'escritor-link': {
				aliases: [ 'authorlink' ]
			},
			date: {}
		}
	},
	expectedParamMapping: {
		// Unnamed param name
		0: '0',
		// Mapped by aliases of source and target
		srcName: 'título',
		// Mapped by aliases of target
		firstname: 'primero-título',
		// Normalized source name, target name match
		'namewithatailingspace ': 'name_with_a_tailing_space',
		// Mapped by aliases of source and target
		author: 'escritor',
		// Mapped by aliases of source and target
		'author-link1': 'escritor-link',
		datum: 'date'
	}
};
describe( 'Template parameter mapping test', () => {
	const mapper = new TemplateParameterMapper(
		test.sourceParams, test.sourceTemplateData, test.targetTemplateData
	);
	it( 'should not have any errors while mapping params', () => {
		deepEqual( mapper.getParameterMap(), ( test.expectedParamMapping ) );
	} );
} );

describe( 'Template parameter mapping with the Citoid maps of both templates', () => {
	// Like en Template:Cite news and es Plantilla:Cita noticia: no shared names or
	// aliases, but both Citoid maps have the "publicationTitle" key.
	const sourceTemplateData = {
		maps: { citoid: { publicationTitle: 'work', date: 'date', url: 'url' } },
		params: { work: { aliases: [ 'newspaper' ] }, date: {}, url: {}, via: {} }
	};
	const targetTemplateData = {
		maps: { citoid: { publicationTitle: 'periódico', date: 'fecha', url: 'url' } },
		params: { periódico: { aliases: [ 'obra' ] }, fecha: {}, url: {}, editorial: {} }
	};

	it( 'should map the source and target params with the same Citoid key', () => {
		const mapper = new TemplateParameterMapper(
			{
				newspaper: { wt: 'The Guardian' },
				date: { wt: '2020' },
				url: { wt: 'https://example.org' },
				via: { wt: 'X' }
			},
			sourceTemplateData, targetTemplateData
		);
		deepEqual( mapper.getParameterMap(), {
			// Alias of "work", and "work" has the same Citoid key as "periódico"
			newspaper: 'periódico',
			date: 'fecha',
			url: 'url'
			// "via": no Citoid key and no name match, so it is not mapped
		} );
	} );
} );

describe( 'Template parameter mapping with Citoid name lists', () => {
	// Like en Template:Cite book and es Plantilla:Cita libro
	const sourceTemplateData = {
		maps: { citoid: {
			author: [ [ 'first', 'last' ], [ 'first2', 'last2' ], [ 'first3', 'last3' ] ],
			editor: [ [ 'editor-first', 'editor-last' ], [ 'editor-first2', 'editor-last2' ] ],
			contributor: 'others'
		} },
		params: {
			first: {}, last: {}, first2: {}, last2: {}, first3: {}, last3: {},
			'editor-first': {}, 'editor-last': {}, 'editor-first2': {}, 'editor-last2': {},
			others: {}
		}
	};
	const targetTemplateData = {
		maps: { citoid: {
			author: [ [ 'nombre', 'apellidos' ], [ 'nombre2', 'apellidos2' ] ],
			editor: [ [ 'nombre-editor', 'apellido-editor' ] ],
			contributor: [ [ 'nombre', 'apellidos' ], [ 'nombre2', 'apellidos2' ] ]
		} },
		params: {
			nombre: {}, apellidos: {}, nombre2: {}, apellidos2: {},
			'nombre-editor': {}, 'apellido-editor': {}
		}
	};

	it( 'should map the names at the same position in the name lists', () => {
		const mapper = new TemplateParameterMapper(
			{
				first: { wt: 'Ada' },
				last: { wt: 'Lovelace' },
				first2: { wt: 'Charles' },
				last2: { wt: 'Babbage' },
				last3: { wt: 'Somerville' },
				'editor-first': { wt: 'Mary' },
				'editor-last': { wt: 'Shelley' },
				'editor-last2': { wt: 'Byron' },
				others: { wt: 'Illustrated by X' }
			},
			sourceTemplateData, targetTemplateData
		);
		deepEqual( mapper.getParameterMap(), {
			first: 'nombre',
			last: 'apellidos',
			first2: 'nombre2',
			last2: 'apellidos2',
			'editor-first': 'nombre-editor',
			'editor-last': 'apellido-editor'
			// "last3" and "editor-last2": the target lists are shorter
			// "others": a single name in the source, a name list in the target
		} );
	} );

	it( 'should match only the listed names, not their aliases', () => {
		// Like en Template:Cite journal and pl Szablon:Cytuj pismo: "author2" is an alias
		// of "last2", but holds a full name, and the target has a field for full names.
		const source = {
			maps: { citoid: { author: [ [ 'first', 'last' ], [ 'first2', 'last2' ] ] } },
			params: {
				first: { aliases: [ 'first1' ] }, last: {},
				first2: {}, last2: { aliases: [ 'author2' ] }
			}
		};
		const target = {
			maps: { citoid: { author: [ [ 'imię', 'nazwisko' ], [ 'imię2', 'nazwisko2' ] ] } },
			params: { imię: {}, nazwisko: {}, imię2: {}, nazwisko2: {}, autor2: {} }
		};
		const mapper = new TemplateParameterMapper(
			{ first1: { wt: 'Ada' }, last: { wt: 'Lovelace' }, author2: { wt: 'Babbage, Charles' } },
			source, target, { author2: 'autor2' }
		);
		deepEqual( mapper.getParameterMap(), {
			// "first1" has the listed name "first", with the number 1
			first1: 'imię',
			last: 'nazwisko',
			// Not "nazwisko2": from the template mapping database
			author2: 'autor2'
		} );
	} );

	it( 'should prefer a target param with the same name', () => {
		// Like pt Predefinição:Citation, which has both "first" and "first1"
		const source = {
			maps: { citoid: { author: [ [ 'first', 'last' ], [ 'first2', 'last2' ] ] } },
			params: { first: { aliases: [ 'first1' ] }, last: { aliases: [ 'last1' ] } }
		};
		const target = {
			maps: { citoid: { author: [ [ 'first', 'last' ], [ 'first2', 'last2' ] ] } },
			params: { first1: {}, last1: {}, first: {}, last: {} }
		};
		const mapper = new TemplateParameterMapper(
			{ first: { wt: 'Ada' }, last1: { wt: 'Lovelace' } },
			source, target
		);
		deepEqual( mapper.getParameterMap(), {
			first: 'first',
			last1: 'last1'
		} );
	} );

	it( 'should match the item number, not the place in the list', () => {
		// Like en Template:Cite book, which lists translator 3 twice
		const source = {
			maps: { citoid: { translator: [
				[ 'translator-first', 'translator-last' ],
				[ 'translator-first2', 'translator-last2' ],
				[ 'translator-first3', 'translator-last3' ],
				[ 'translator-first3', 'translator-last3' ],
				[ 'translator-first4', 'translator-last4' ]
			] } },
			params: {}
		};
		const target = {
			maps: { citoid: { translator: [
				[ 'prénom-traducteur', 'nom-traducteur' ],
				[ 'prénom-traducteur2', 'nom-traducteur2' ],
				[ 'prénom-traducteur3', 'nom-traducteur3' ],
				[ 'prénom-traducteur4', 'nom-traducteur4' ]
			] } },
			params: {
				'prénom-traducteur': {}, 'nom-traducteur': {},
				'prénom-traducteur2': {}, 'nom-traducteur2': {},
				'prénom-traducteur3': {}, 'nom-traducteur3': {},
				'prénom-traducteur4': {}, 'nom-traducteur4': {}
			}
		};
		const mapper = new TemplateParameterMapper(
			{ 'translator-first3': { wt: 'Ada' }, 'translator-last4': { wt: 'Babbage' } },
			source, target
		);
		deepEqual( mapper.getParameterMap(), {
			'translator-first3': 'prénom-traducteur3',
			'translator-last4': 'nom-traducteur4'
		} );
	} );

	it( 'should not match an item of another size', () => {
		// Like hu Sablon:Cite web, where author 2 is one full name: [ "author" ]
		const source = {
			maps: { citoid: { author: [ [ 'first', 'last' ], [ 'first2', 'last2' ] ] } },
			params: {}
		};
		const target = {
			maps: { citoid: { author: [ [ 'utónév', 'vezetéknév' ], [ 'szerző' ] ] } },
			params: { utónév: {}, vezetéknév: {}, szerző: {} }
		};
		const mapper = new TemplateParameterMapper(
			{ first: { wt: 'Ada' }, first2: { wt: 'Charles' } },
			source, target
		);
		deepEqual( mapper.getParameterMap(), {
			first: 'utónév'
			// Not "first2": "szerző" holds a full name
		} );
	} );
} );
