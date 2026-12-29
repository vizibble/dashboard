/**
 * Works out calculated parameters, e.g. `temperature * 1.8 + 32`.
 * Supports + - * /, brackets, numbers and parameter keys. We parse it ourselves because formulas are
 * typed in by users and must never reach eval().
 *
 * `rise(energy)` is how much a running total went up since the last reading.
 *
 * Dividing by zero or using a missing value gives null, and the caller decides how to show that.
 */

// Tokeniser

type TokenKind = 'num' | 'var' | 'op' | 'lparen' | 'rparen' | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
}

/** The variable name for how much a running total went up since the last reading. */
export const riseOf = (key: string) => `rise(${key})`;

function tokenise(expr: string): Token[] {
  const tokens: Token[] = [];

  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (!ch || /\s/.test(ch)) {
      i++;
      continue;
    }

    // People type .5 as well as 0.5
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] ?? ''))) {
      let num = '';

      while (i < expr.length && /[0-9.]/.test(expr[i] ?? '')) {
        num += expr[i++];
      }
      tokens.push({ kind: 'num', value: num });
      continue;
    }

    // Treat rise(key) as a single variable. The caller passes its value in like any other.
    const rise = /^rise\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/.exec(expr.slice(i));

    if (rise?.[1]) {
      tokens.push({ kind: 'var', value: riseOf(rise[1]) });
      i += rise[0].length;
      continue;
    }

    // Keep in step with isFormulaKey
    if (/[A-Za-z_]/.test(ch)) {
      let name = '';

      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i] ?? '')) {
        name += expr[i++];
      }
      tokens.push({ kind: 'var', value: name });
      continue;
    }

    if (['+', '-', '*', '/'].includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', value: ')' });
      i++;
      continue;
    }

    throw new Error(`Unexpected character: ${ch}`);
  }

  tokens.push({ kind: 'eof', value: '' });

  return tokens;
}

// Parser. One method per line below, and the lower ones bind tighter:
//   expr:    term (('+' | '-') term)*
//   term:    unary (('*' | '/') unary)*
//   unary:   ('-' | '+')? primary
//   primary: NUM | VAR | '(' expr ')'

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly variables: Record<string, number | null>,
  ) {}

  parse(): number | null {
    const result = this.parseExpr();

    if (this.peek().kind !== 'eof') {
      throw new Error('Unexpected token after expression');
    }

    return result;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { kind: 'eof', value: '' };
  }

  private consume(): Token {
    const token = this.tokens[this.pos];

    if (!token) {
      return { kind: 'eof', value: '' };
    }
    this.pos++;

    return token;
  }

  private parseExpr(): number | null {
    let left = this.parseTerm();

    while (this.peek().kind === 'op' && ['+', '-'].includes(this.peek().value)) {
      const op = this.consume().value;

      const right = this.parseTerm();

      // If one value is missing the whole result is, otherwise it would count as 0
      if (left === null || right === null) {
        left = null;
      } else {
        left = op === '+' ? left + right : left - right;
      }
    }

    return left;
  }

  private parseTerm(): number | null {
    let left = this.parseUnary();

    while (this.peek().kind === 'op' && ['*', '/'].includes(this.peek().value)) {
      const op = this.consume().value;

      const right = this.parseUnary();

      if (left === null || right === null) {
        left = null;
      } else if (op === '*') {
        left = left * right;
      } else {
        // null, because Infinity means nothing on a widget
        left = right === 0 ? null : left / right;
      }
    }

    return left;
  }

  private parseUnary(): number | null {
    if (this.peek().kind === 'op' && this.peek().value === '-') {
      this.consume();
      const val = this.parsePrimary();

      return val === null ? null : -val;
    }
    if (this.peek().kind === 'op' && this.peek().value === '+') {
      this.consume();
    }

    return this.parsePrimary();
  }

  private parsePrimary(): number | null {
    const token = this.peek();

    if (token.kind === 'num') {
      this.consume();

      return Number(token.value);
    }

    if (token.kind === 'var') {
      this.consume();
      // Not passed in, so treat it like a missing reading
      const val = this.variables[token.value];

      return val === undefined ? null : val;
    }

    if (token.kind === 'lparen') {
      this.consume();
      const val = this.parseExpr();

      if (this.peek().kind !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      this.consume();

      return val;
    }

    throw new Error(`Unexpected token: ${token.value || token.kind}`);
  }
}

// Public API

/** The keys a formula uses, and whether it wants the value itself or its rise. */
export function formulaInputs(expr: string) {
  return validateFormula(expr).variables.map((name) => {
    const key = /^rise\((.+)\)$/.exec(name)?.[1];

    return key ? { key, rise: true } : { key: name, rise: false };
  });
}

/** Metric keys can have dots and dashes, but in a formula a dash would read as a minus. */
export const isFormulaKey = (key: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key);

/** Null if the formula is empty or broken, a value is missing, or it divides by zero. */
export function evaluateFormula(expr: string, variables: Record<string, number | null>): number | null {
  if (!expr.trim()) {
    return null;
  }
  try {
    return new Parser(tokenise(expr), variables).parse();
  } catch {
    return null;
  }
}

/** For checking a formula while someone types it. Also returns the variables it uses. */
export function validateFormula(expr: string): {
  valid: boolean;
  error?: string;
  variables: string[];
} {
  if (!expr.trim()) {
    return { valid: false, error: 'Formula is empty', variables: [] };
  }

  const variables = new Set<string>();

  try {
    const tokens = tokenise(expr);

    for (const tok of tokens) {
      if (tok.kind === 'var') {
        variables.add(tok.value);
      }
    }

    // The parser needs some values to run. 1 will do, we only care if it throws
    const testVars: Record<string, number | null> = {};

    for (const v of variables) {
      testVars[v] = 1;
    }

    new Parser(tokens, testVars).parse();

    return { valid: true, variables: [...variables].sort() };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid formula',
      variables: [...variables].sort(),
    };
  }
}

/** Works out every calculated field for one moment. Fields can use each other, a loop gives null. */
export function evaluateFields(
  fields: { key: string; formula: string | null }[],
  known: Map<string, number | null>,
) {
  const formulas = new Map(fields.map((field) => [field.key, field.formula ?? '']));

  const values = new Map(known);

  const work = (name: string): number | null => {
    const value = values.get(name);

    const formula = formulas.get(name);

    if (value !== undefined || formula === undefined) {
      return value ?? null;
    }
    values.set(name, null);
    const variables = Object.fromEntries(
      formulaInputs(formula).map(({ key, rise }) => {
        const variable = rise ? riseOf(key) : key;

        return [variable, work(variable)];
      }),
    );

    const result = evaluateFormula(formula, variables);

    values.set(name, result !== null && Number.isFinite(result) ? result : null);

    return values.get(name) ?? null;
  };

  return fields.map(({ key }) => ({ key, value: work(key) }));
}
