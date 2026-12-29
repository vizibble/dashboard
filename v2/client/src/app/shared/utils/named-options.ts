/** Records with a name, as the options of a select. */
export const namedOptions = (records: { id: string; name: string }[]) =>
  records.map(({ id, name }) => ({ id, label: name }));
