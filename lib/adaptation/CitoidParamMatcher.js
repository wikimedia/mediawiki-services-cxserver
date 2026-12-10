import { getProp } from '../util.js';

// Digits of every numbering system, such as "3" and "৩", with their values
const digitValues = new Map();
for ( const numberingSystem of Intl.supportedValuesOf( 'numberingSystem' ) ) {
	const format = new Intl.NumberFormat( 'en', { numberingSystem, useGrouping: false } );
	for ( let digit = 0; digit < 10; digit++ ) {
		digitValues.set( format.format( digit ), digit );
	}
}

/**
 * The number in a param name, in any script. No number counts as 1.
 * Example: "last3" → 3, "প্রথমাংশ৩" → 3, "first" → 1.
 *
 * @param {string} name
 * @return {number}
 */
function nameNumber( name ) {
	const numbers = name.match( /\p{Nd}+/gu );
	if ( !numbers ) {
		return 1;
	}
	return Number( [ ...numbers.join( '' ) ].map( ( digit ) => digitValues.get( digit ) ).join( '' ) );
}

/**
 * A param name in a Citoid name list, without its number, and its number.
 * No number counts as 1. Example: "first", "first1" → "first 1", "editor2-last" → "editor-last 2".
 *
 * @param {string} name
 * @return {string}
 */
function listedName( name ) {
	const numbers = name.match( /\p{Nd}+/gu ) || [ '1' ];
	return `${ name.replace( /\p{Nd}+/gu, '' ) } ${ numbers.join( ',' ) }`;
}

/**
 * @param {*} value A Citoid map value
 * @return {string[]} The param names in a single name or a flat list of names
 */
function citoidNames( value ) {
	return ( Array.isArray( value ) ? value : [ value ] )
		.filter( ( name ) => typeof name === 'string' );
}

/**
 * @param {*} value A Citoid map value
 * @return {boolean} The value is a name list, such as [ [ "first", "last" ], [ "first2", "last2" ] ]
 */
function isNameList( value ) {
	return Array.isArray( value ) && value.length > 0 && value.every( Array.isArray );
}

/**
 * Match the params of two templates through the Citoid maps in their TemplateData.
 *
 * A Citoid map links Citoid keys, such as "title" or "author", to template params.
 * Two params linked to the same key hold the same information. Example, en
 * Template:Cite book and pl Szablon:Cytuj książkę:
 *
 *     en: { title: "title", author: [ [ "first", "last" ], [ "first2", "last2" ] ] }
 *     pl: { title: "tytuł", author: [ [ "imię", "nazwisko" ], [ "imię2", "nazwisko2" ] ] }
 *
 * - Single names: "title" and "tytuł" have the same key. See getAliases().
 * - Name lists: one item per person, [ first name, last name ]. "first2" and
 *   "imię2" are both the first name of person 2. See findTargetInNameLists().
 */
class CitoidParamMatcher {
	/**
	 * @param {Object} sourceTemplateData
	 * @param {Object} targetTemplateData
	 */
	constructor( sourceTemplateData, targetTemplateData ) {
		this.sourceMap = getProp( [ 'maps', 'citoid' ], sourceTemplateData ) || {};
		this.targetMap = getProp( [ 'maps', 'citoid' ], targetTemplateData ) || {};
		this.targetParams = targetTemplateData.params || {};
		// Single names. Target param => source params with the same Citoid key
		this.sourceNamesForTarget = {};
		// Name lists. Listed source name => target param
		this.targetForListedName = {};

		for ( const key in this.targetMap ) {
			const sourceValue = this.sourceMap[ key ];
			const targetValue = this.targetMap[ key ];
			if ( isNameList( sourceValue ) && isNameList( targetValue ) ) {
				this.matchNameLists( sourceValue, targetValue );
			} else {
				for ( const targetName of citoidNames( targetValue ) ) {
					this.sourceNamesForTarget[ targetName ] = [
						...( this.sourceNamesForTarget[ targetName ] || [] ),
						...citoidNames( sourceValue )
					];
				}
			}
		}
	}

	/**
	 * Match the names in two name lists, one item per person, such as
	 * [ [ "first", "last" ], [ "first2", "last2" ] ].
	 *
	 * A source name matches the target name with the same place in its item
	 * (the first or the last name), in an item of the same size, with the same
	 * item number. The order of the items doesn't matter: en Template:Cite book
	 * lists translator 3 twice, and the names after it must not move by one.
	 *
	 * @param {Array[]} sourceList
	 * @param {Array[]} targetList
	 */
	matchNameLists( sourceList, targetList ) {
		const placeOf = ( item, j, name ) => `${ item.length } ${ j } ${ nameNumber( `${ name }` ) }`;
		// Place => target param
		const targetNames = {};
		for ( const item of targetList ) {
			item.forEach( ( targetName, j ) => {
				const place = placeOf( item, j, targetName );
				if (
					typeof targetName === 'string' && targetName in this.targetParams &&
					!( place in targetNames )
				) {
					targetNames[ place ] = targetName;
				}
			} );
		}
		for ( const item of sourceList ) {
			item.forEach( ( sourceName, j ) => {
				const place = placeOf( item, j, sourceName );
				if (
					typeof sourceName === 'string' && place in targetNames &&
					!( listedName( sourceName ) in this.targetForListedName )
				) {
					this.targetForListedName[ listedName( sourceName ) ] = targetNames[ place ];
				}
			} );
		}
	}

	/**
	 * Find the target param for a source param in a Citoid name list.
	 *
	 * The source param must have the listed name, with or without its number, not an
	 * alias: in en Template:Cite book, "author2" is an alias of "last2" but holds a
	 * full name. When the target has a param with the same name, that one is used:
	 * pt Predefinição:Citation has both "first" and "first1".
	 *
	 * @param {string} sourceName
	 * @return {string|undefined}
	 */
	findTargetInNameLists( sourceName ) {
		const targetName = this.targetForListedName[ listedName( sourceName ) ];
		if ( !targetName ) {
			return undefined;
		}
		return sourceName in this.targetParams ? sourceName : targetName;
	}

	/**
	 * Get the names that the Citoid maps link to a target param, for the name and alias match.
	 *
	 * @param {string} targetName
	 * @return {string[]}
	 */
	getAliases( targetName ) {
		return [
			// A param with the same name as a Citoid key, such as "title"
			...citoidNames( this.sourceMap[ targetName ] ),
			...citoidNames( this.targetMap[ targetName ] ),
			// Source params with the same Citoid key as this target param
			...( this.sourceNamesForTarget[ targetName ] || [] )
		];
	}
}

export default CitoidParamMatcher;
