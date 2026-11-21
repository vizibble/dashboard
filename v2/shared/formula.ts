/**
 * Safe arithmetic expression evaluator for widget formula fields.
 *
 * Supports the four basic operators (+, -, *, /), parentheses, numeric
 * literals, and variable references (A–Z, optionally suffixed with a single
 * digit, e.g. A, B, A1, B2).  No `eval()` is used anywhere.
 *
 * Division by zero and any unreferenced variable both yield `null`; the caller
 * decides how to surface that (typically as "–" in the UI).
 */

// ---------------------------------------------------------------------------
// Tokeniser
// ---------------------------------------------------------------------------

type TokenKind = 'num' | 'var' | 'op' | 'lparen' | 'rparen' | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
}

function tokenise(expr: string): Token[] {
  const tokens: Token[] = [];

  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (!ch || /\s/.test(ch)) {
      i++;
      continue;
    }

    // Leading dot is accepted (.5 → 0.5) so users don't have to type the zero.
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] ?? ''))) {
      let num = '';

      while (i < expr.length && /[0-9.]/.test(expr[i] ?? '')) {
        num += expr[i++];
      }
      tokens.push({ kind: 'num', value: num });
      continue;
    }

    // Variable names are always upper-case so the tokeniser never clashes with
    // operator letters, and aliases are easy to spot at a glance.
    if (/[A-Z]/.test(ch)) {
      let name = ch;

      i++;
      if (/[0-9]/.test(expr[i] ?? '')) {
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

// ---------------------------------------------------------------------------
// Recursive-descent parser
//
// Grammar (standard precedence — lowest to highest):
//   expr   → term   (('+' | '-') term)*
//   term   → unary  (('*' | '/') unary)*
//   unary  → ('-' | '+')? primary
//   primary → NUM | VAR | '(' expr ')'
// ---------------------------------------------------------------------------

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

      // Propagate null through the whole expression — a missing value poisons
      // the result rather than silently treating it as zero.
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
        // Division by zero returns null instead of Infinity so widgets show "–"
        // rather than a meaningless value.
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
      // An alias that wasn't supplied by the caller is treated as null so the
      // entire formula evaluates to null — same as a missing reading.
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

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Evaluates a formula string against a map of alias → current value.
 * Returns `null` when any referenced variable is null, the formula is empty,
 * or division by zero is encountered.
 */
export function evaluateFormula(expr: string, variables: Record<string, number | null>): number | null {
  if (!expr.trim()) {return null;}
  try {
    return new Parser(tokenise(expr), variables).parse();
  } catch {
    return null;
  }
}

/**
 * Checks whether a formula string parses correctly and returns the variable
 * names it references.  Use this in the editor to give inline feedback before
 * the widget is saved.
 */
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
      if (tok.kind === 'var') {variables.add(tok.value);}
    }

    // Parse with every referenced variable set to 1 — we only care about
    // structural validity, not the actual result.
    const testVars: Record<string, number | null> = {};

    for (const v of variables) {testVars[v] = 1;}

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
