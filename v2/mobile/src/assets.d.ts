/** Metro resolves image imports to a device id. */
declare module '*.png' {
  const device: number;

  export default device;
}
