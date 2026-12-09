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
