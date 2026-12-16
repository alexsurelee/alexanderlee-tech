/**
 * ISBN handling. Reviews are keyed by ISBN-13; ISBN-10 input is converted.
 * Hyphens and spaces are ignored, and an ISBN-10 may end in X.
 */

function digitsOf(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

function isbn13CheckDigit(first12: string): string {
  const sum = [...first12].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}

function isbn10CheckDigit(first9: string): string {
  const sum = [...first9].reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? 'X' : String(check);
}

export function isValidIsbn13(input: string): boolean {
  const isbn = digitsOf(input);
  return /^97[89]\d{10}$/.test(isbn) && isbn13CheckDigit(isbn.slice(0, 12)) === isbn[12];
}

export function isValidIsbn10(input: string): boolean {
  const isbn = digitsOf(input);
  return /^\d{9}[\dX]$/.test(isbn) && isbn10CheckDigit(isbn.slice(0, 9)) === isbn[9];
}

/** The ISBN-13 for a valid ISBN-10 or ISBN-13, or undefined when the input is not one. */
export function normaliseIsbn(input: string): string | undefined {
  const isbn = digitsOf(input);
  if (isValidIsbn13(isbn)) return isbn;
  if (isValidIsbn10(isbn)) {
    const first12 = `978${isbn.slice(0, 9)}`;
    return first12 + isbn13CheckDigit(first12);
  }
  return undefined;
}

/** The ISBN-10 for a 978 ISBN-13. 979 ISBNs have no ISBN-10. */
export function toIsbn10(isbn13: string): string | undefined {
  const isbn = digitsOf(isbn13);
  if (!isValidIsbn13(isbn) || !isbn.startsWith('978')) return undefined;
  const first9 = isbn.slice(3, 12);
  return first9 + isbn10CheckDigit(first9);
}
