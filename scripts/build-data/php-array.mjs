// Parses the PHP array literal that commerceguys/addressing uses for its
// address formats, so the data build does not need PHP. It understands only
// what that file uses: [ ], =>, commas, single- and double-quoted strings,
// and // comments.

export function parsePhpArray(source) {
	let pos = 0;

	const fail = message => {
		throw new Error(`${ message } at offset ${ pos }: ${ JSON.stringify(source.slice(pos, pos + 40)) }`);
	};

	const skip = () => {
		while (pos < source.length) {
			if (/\s/.test(source[pos])) {
				pos++;
			} else if (source.startsWith('//', pos)) {
				pos = source.indexOf('\n', pos);
				if (-1 === pos) {
					pos = source.length;
				}
			} else {
				break;
			}
		}
	};

	const string = () => {
		const quote = source[pos++];
		let out = '';
		while (source[pos] !== quote) {
			if (pos >= source.length) {
				fail('Unterminated string');
			}
			let char = source[pos++];
			if ('\\' === char) {
				const next = source[pos];
				if ("'" === quote) {
					// Single quotes only escape \\ and \'
					if ('\\' === next || "'" === next) {
						char = next;
						pos++;
					}
				} else {
					const escapes = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', $: '$' };
					if (next in escapes) {
						char = escapes[next];
						pos++;
					}
				}
			}
			out += char;
		}
		pos++;
		return out;
	};

	const value = () => {
		skip();
		const char = source[pos];
		if ('[' === char) {
			return array();
		}
		if ("'" === char || '"' === char) {
			return string();
		}
		const literal = /^(true|false|null|-?\d+(?:\.\d+)?)/.exec(source.slice(pos));
		if (!literal) {
			fail('Unexpected token');
		}
		pos += literal[0].length;
		return JSON.parse(literal[0]);
	};

	const array = () => {
		pos++; // [
		const list = [];
		const map = {};
		let isMap = false;
		for (;;) {
			skip();
			if (']' === source[pos]) {
				pos++;
				return isMap ? map : list;
			}
			const item = value();
			skip();
			if (source.startsWith('=>', pos)) {
				pos += 2;
				isMap = true;
				map[item] = value();
			} else {
				list.push(item);
			}
			skip();
			if (',' === source[pos]) {
				pos++;
			} else if (']' !== source[pos]) {
				fail('Expected , or ]');
			}
		}
	};

	skip();
	return value();
}

// Returns the array literal returned by the named method in a PHP class file.
export function extractReturnedArray(php, method) {
	const start = php.indexOf(`function ${ method }(`);
	if (-1 === start) {
		throw new Error(`Could not find ${ method }()`);
	}
	const open = php.indexOf('return [', start) + 'return '.length;
	return parsePhpArray(php.slice(open));
}
