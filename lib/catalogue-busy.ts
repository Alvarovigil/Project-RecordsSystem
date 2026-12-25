/** El catálogo pide esperar `retryAfter` segundos: no es un fallo, es un «ahora no». */
export class CatalogueBusyError extends Error {
  constructor(
    message: string,
    readonly retryAfter: number,
  ) {
    super(message);
    this.name = "CatalogueBusyError";
  }
}
