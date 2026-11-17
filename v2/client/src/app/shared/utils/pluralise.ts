/** "1 device", "3 devices". Pass `plural` for irregular nouns. */
export function pluralise(count: number, noun: string, plural = `${noun}s`) {
  return `${count} ${count === 1 ? noun : plural}`;
}
