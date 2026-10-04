import type { Pool } from 'pg';
import { PgBoss } from 'pg-boss';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type { Dependencias } from '../../dependencias';
import { ServicioNotificaciones, COLA_CORREOS, type TrabajoCorreo } from './contrato';
import type { EventoSolicitud, Rol } from '@alfa/shared';

export class ServicioNotificacionesPg implements ServicioNotificaciones {
  constructor(
    private readonly db: Pool,
    private readonly deps: Dependencias,
    private readonly boss: PgBoss
  ) {}

  registrarSuscriptores(bus: BusDeEventos): void {
    // Usamos el tipo exacto de los eventos desde tu paquete compartido
    const eventosARegistrar: Array<EventoSolicitud['evento']> = [
      "solicitud_en_revision",
      "solicitud_aprobada",
      "solicitud_rechazada",
      "solicitud_cancelada",
      "pago_confirmado"
    ];

    for (const nombreEvento of eventosARegistrar) {
      bus.suscribir(nombreEvento, async (evento: any) => {
        try {
          const empresa_id = evento.empresa_id;
          const solicitud_id = evento.solicitud_id || evento.id;
          
          // OJO: Asegúrate de que tu evento traiga el empleado_id para poder notificar al dueño
          const empleado_id = evento.empleado_id; 
          
          const reglas = await this.deps.empresas.listarReglas(empresa_id, nombreEvento);
          
          for (const regla of reglas) {
            let usuarios: any[] = []; 

            // 1. Validamos si el destinatario es un rol contextual o un grupo general
            if (regla.rolDestinatario === 'EMPLEADO_SOLICITANTE') {
              const usuarioSolicitante = await this.deps.empresas.obtenerUsuarioDeEmpleado(empresa_id, empleado_id);
              if (usuarioSolicitante) {
                usuarios = [usuarioSolicitante];
              }
            } else {
              // Si es ADMIN_RRHH, FINANZAS, etc., listamos al grupo. 
              // Usamos "as Rol" porque ya descartamos el tipo que no es compatible
              usuarios = await this.deps.empresas.listarUsuariosPorRol(empresa_id, regla.rolDestinatario as Rol);
            }
            
            // 2. Procesamos las notificaciones y encolamos los correos
            for (const usuario of usuarios) {
              const result = await this.db.query(
                `INSERT INTO notificacion (usuario_id, evento, mensaje, estado_envio, leida) 
                 VALUES ($1, $2, $3, 'PENDIENTE', false) RETURNING id`,
                [usuario.id, nombreEvento, `Actualización de solicitud: ${solicitud_id}`]
              );
              
              const notificacionIdGenerado = result.rows[0].id;

              const trabajo: TrabajoCorreo = {
                notificacionId: notificacionIdGenerado, 
                para: usuario.email, 
                asunto: 'Actualización de Solicitud ALFA',
                cuerpo: `La solicitud ${solicitud_id} ha cambiado al estado: ${nombreEvento}.`,
                evento: nombreEvento
              };
              
              await this.boss.send(COLA_CORREOS, trabajo);
            }
          }
        } catch (error) {
          console.error(`[Notificaciones] Error procesando evento ${nombreEvento}:`, error);
        }
      });
    }
  }
}