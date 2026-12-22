"use client";
import MuroPagoBase from "./MuroPagoBase";
import { LIMITE_DESCARGAS, VENTANA_ACCESO_DIAS } from "@/lib/accesoComun";

interface Props {
  tableroId: string;
  titulo: string;
  precioCentavos: number;
}

export default function MuroDashboard({ tableroId, titulo, precioCentavos }: Props) {
  const precio = (precioCentavos / 100).toFixed(2);
  return (
    <MuroPagoBase
      id={tableroId}
      idField="tableroId"
      endpoint="/api/dashboard/comprar"
      titulo={titulo}
      heading={`Comprar por $${precio} USD`}
      descripcionAntes="Acceso permanente en pantalla al tablero "
      descripcionDespues={`. El enlace te llega por correo y funciona en cualquier dispositivo. El Excel se puede descargar durante ${VENTANA_ACCESO_DIAS} días, hasta ${LIMITE_DESCARGAS} veces.`}
      botonLabel={`Comprar por $${precio} USD`}
      precioCentavos={precioCentavos}
    />
  );
}
