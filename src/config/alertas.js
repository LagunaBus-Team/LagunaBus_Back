function leerEnteroPositivo(nombre, valorPredeterminado) {
  const valor = process.env[nombre];
  if (valor === undefined || valor === '') return valorPredeterminado;

  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero < 1) {
    throw new TypeError(`${nombre} debe ser un entero positivo.`);
  }
  return numero;
}

export const configuracionAlertas = {
  umbral: leerEnteroPositivo('ALERTAS_UMBRAL', 4),
  ventanaMinutos: leerEnteroPositivo('ALERTAS_VENTANA_MINUTOS', 60),
};