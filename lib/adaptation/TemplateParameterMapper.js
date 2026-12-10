import CitoidParamMatcher from './CitoidParamMatcher.js';

class TemplateParameterMapper {
	constructor( sourceParams, sourceTemplateData, targetTemplateData, mappingFromDatabase = {} ) {
		this.sourceParams = sourceParams;
		this.sourceTemplateData = sourceTemplateData;
		this.targetTemplateData = targetTemplateData;
		this.parameterMap = {};
		this.parametersAreMapped = false;
		this.mappingFromDatabase = mappingFromDatabase;
	}

	getAdaptedParameters() {
		const adaptedParameters = {};
		const parameterMap = this.getParameterMap();
		for ( const name in this.sourceParams ) {
			if ( name in parameterMap ) {
				adaptedParameters[ parameterMap[ name ] ] = this.sourceParams[ name ];
			}
		}

		return adaptedParameters;
	}

	getMandatoryParamsForTarget() {
		if ( !this.targetTemplateData.params ) {
			return [];
		}
		return Object.keys( this.targetTemplateData.params ).filter(
			( paramName ) => this.targetTemplateData.params[ paramName ].required === true
		);
	}

	getOptionalParamsForTarget() {
		if ( !this.targetTemplateData.params ) {
			return [];
		}
		return Object.keys( this.targetTemplateData.params ).filter(
			( paramName ) => this.targetTemplateData.params[ paramName ].required === false
		);
	}

	/**
	 * Find target template parameter mapping for all the parameters in source template.
	 *
	 * Each source param goes through these steps, and the first match wins:
	 *
	 * - Unnamed params (1, 2, 3...) keep their number.
	 * - Step 1, people's names: the same person number and name part in the Citoid
	 *   name lists. Example: en Cite book "first3" → pl Cytuj książkę "imię3", both
	 *   the first name of author 3. See CitoidParamMatcher.findTargetInNameLists().
	 * - Step 2, names and aliases: a target param whose name, TemplateData aliases or
	 *   Citoid key match the source param name or its aliases. Example: "title" →
	 *   "tytuł", both linked to the Citoid key "title". The first target param in
	 *   TemplateData order wins.
	 * - Step 3, database: the templatemapping database, when nothing above matched.
	 *
	 * Step 1 comes before step 2, because an alias can point to the wrong field: en
	 * "last" has the alias "author", and ja Cite web "author" is a full name field.
	 *
	 * @return {Object} Object with mapping from each source param to param name in target template.
	 */
	getParameterMap() {
		if ( this.parametersAreMapped ) {
			return this.parameterMap;
		}

		const citoid = new CitoidParamMatcher( this.sourceTemplateData, this.targetTemplateData );

		for ( const name in this.sourceParams ) {
			if ( !isNaN( name ) ) {
				// Unnamed parameters, which are named 1, 2, 3...
				this.parameterMap[ name ] = name;
				continue;
			}

			if ( !this.targetTemplateData.params ) {
				// No params in target template data definition
				continue;
			}

			// Step 1: the same person and name part in the Citoid name lists,
			// such as the first name of author 3
			const citoidTarget = citoid.findTargetInNameLists( name );
			if ( citoidTarget ) {
				this.parameterMap[ name ] = citoidTarget;
				continue;
			}

			// Step 2: the same name, a TemplateData alias or the same Citoid key.
			// Try to locate this source param in the source template data definition
			const normalizedKey = name.trim().toLowerCase().replace( /[\s+_-]+/g, '' );
			const sourceTemplateParam = this.sourceTemplateData.params[ name ] ||
				this.sourceTemplateData.params[ normalizedKey ];
			let sourceAliases = sourceTemplateParam ? sourceTemplateParam.aliases : [];

			if ( !sourceTemplateParam ) {
				// The source param name can be in the aliases of other params in source
				//  template data. If so find that param and add aliases to sourceAliases
				const paramMatchingAlias = Object.keys( this.sourceTemplateData.params ).find(
					( key ) => ( this.sourceTemplateData.params[ key ].aliases || [] )
						.includes( name )
				);
				if ( paramMatchingAlias ) {
					sourceAliases.push( paramMatchingAlias );
					sourceAliases = sourceAliases.concat(
						this.sourceTemplateData.params[ paramMatchingAlias ].aliases || []
					);
				}
			}
			const sourceKeyAndAliases = new Set( sourceAliases );
			sourceKeyAndAliases.add( name );
			sourceKeyAndAliases.add( normalizedKey );

			// Search in the aliases for a match - case insensitive.
			for ( const paramName in this.targetTemplateData.params ) {
				const param = this.targetTemplateData.params[ paramName ];

				const targetKeyAndAliases = new Set(
					[
						...( param.aliases || [] ),
						paramName,
						...citoid.getAliases( paramName )
					]
				);

				// Find intersection of sourceKeyAndAliases and targetKeyAndAliases
				const match = ( [ ...targetKeyAndAliases ].some( ( key ) =>
					// key can be integer or string.
					 sourceKeyAndAliases.has(
						`${ key }`.trim().toLowerCase().replace( /[\s+_-]+/g, '' )
					)
				 ) );

				if ( match ) {
					// Found a match
					this.parameterMap[ name ] = paramName;
					break;
				}
			}
			// Still not found? Try templatemapping database
			if ( !this.parameterMap[ name ] && this.mappingFromDatabase[ name ] ) {
				this.parameterMap[ name ] = this.mappingFromDatabase[ name ];
			}
		}

		this.parametersAreMapped = true;
		return this.parameterMap;
	}
}

export default TemplateParameterMapper;
