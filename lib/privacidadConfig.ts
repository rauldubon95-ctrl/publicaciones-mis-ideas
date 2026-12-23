// Constantes que comparten el aviso de privacidad, la interfaz del asistente y las
// rutas que guardan aportes. Viven en un solo sitio para que lo que se PROMETE a
// la persona y lo que el sistema HACE no puedan separarse sin que se note.

/**
 * Versión del aviso de privacidad (fecha de su última modificación material).
 * Se guarda con cada aporte como prueba de QUÉ aviso aceptó la persona
 * (la carga de la prueba del consentimiento recae en quien trata los datos).
 * Súbela cada vez que cambie algo sustancial en /privacidad.
 */
export const AVISO_VERSION = "2026-12-23";

/** Días que se conserva un aporte del asistente. Debe coincidir con RETENCION_APORTES_DIAS del Worker. */
export const RETENCION_APORTES_DIAS = 180;

/** Límites de los textos de un aporte (idénticos a los del Worker). */
export const LIMITES_APORTE = { pregunta: 1500, respuesta: 6000, comentario: 500 } as const;
