// Teléfono del formulario de solicitudes: solo dígitos, espacios y un "+" inicial.

/** Quita lo que no sea número. Guiones, puntos y paréntesis pegados pasan a espacio. */
export function limpiarTelefono(valor: string): string {
 const conEspacios = valor.replace(/[-.()]/g, ' ');
 const inicioConMas = conEspacios.trimStart().startsWith('+');
 const soloPermitidos = conEspacios.replace(/[^0-9 ]/g, '').replace(/ {2,}/g, ' ').trimStart();
 return inicioConMas ? `+${soloPermitidos}` : soloPermitidos;
}

/**
 * Devuelve el mensaje de error, o '' si el número sirve.
 * Colombia: 10 dígitos (celular 3xx o fijo 60x), o 57 + 10 dígitos.
 * Otro país: "+" con el indicativo y entre 8 y 15 dígitos en total.
 */
export function errorTelefono(valor: string): string {
 const texto = valor.trim();
 if (!texto) return '';
 if (!/^\+?[0-9 ]+$/.test(texto)) return 'Escribe solo números en el celular.';
 const digitos = texto.replace(/\D/g, '');
 if (texto.startsWith('+')) {
  if (digitos.startsWith('57') ? digitos.length === 12 : digitos.length >= 8 && digitos.length <= 15) return '';
  return 'Revisa el número: con "+" va el indicativo del país y el número completo, por ejemplo +57 312 000 0000.';
 }
 if (digitos.length === 10 || (digitos.length === 12 && digitos.startsWith('57'))) return '';
 return 'Escribe un número de 10 dígitos, por ejemplo 312 000 0000. Si es de otro país, empieza con + y el indicativo.';
}
