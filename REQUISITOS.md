# Seguimiento de requisitos de HBGDates

| ID | Requisito | Estado |
| --- | --- | --- |
| REQ-001 | Autenticación y gestión de sesión | ✅ Cerrado |
| REQ-002 | Gestión de perfiles y permisos | ⏸️ Pospuesto al PMV |
| REQ-003 | Gestión de servicios | ✅ Cerrado |
| REQ-004 | Gestión de clientas | ✅ Cerrado |
| REQ-005 | Gestión de ubicaciones | ✅ Cerrado |
| REQ-006 | Gestión de citas y reservas | ✅ Cerrado |
| REQ-007 | Calendario y disponibilidad para usuarios | ✅ Cerrado |
| REQ-008 | Gestión de pagos y señales | ✅ Cerrado |
| REQ-009 | Notificaciones | 🔴 Pendiente |
| REQ-010 | Panel de control | 🟠 En validación |

## REQ-010 — Panel de control

El panel reúne Resumen y Finanzas (REQ-008). Resumen incluye actividad diaria, próximas citas, solicitudes pendientes e indicadores mensuales de ocupación, servicios, clientas y resultado económico.

## REQ-007 — Calendario y disponibilidad para usuarios

- En Calendario → Horario semanal se define la semana habitual, con varios tramos por día. Por defecto no se ofrecen horas hasta configurar los tramos o añadir una apertura extraordinaria.
- En Bloqueos y excepciones se pueden abrir o cerrar días y franjas. Los bloqueos prevalecen y las citas existentes se mantienen.
- En Configuración se ajustan el intervalo de inicio (30 min), el desplazamiento (15 min antes y 15 después fuera del estudio), la antelación mínima (24 h) y el aviso para modificaciones o cancelaciones (48 h). No hay límite comercial de antelación. El calendario usa la hora de España peninsular.
- En `/reservar` se eligen los servicios de cada persona, una ubicación común y un horario compatible. Solo se ofrecen servicios activos con duración válida. Los márgenes se aplican una vez al grupo y se conservan al cambiar la configuración.
- La solicitud bloquea el tramo hasta que la maquilladora la resuelve en Agenda. Al aceptar se crea o vincula una ficha por participante. Al rechazar se libera el horario. El coste del desplazamiento se revisa en la reserva.
- Las visitantes solicitan cambios o cancelaciones por contacto directo. La maquilladora aplica el plazo manualmente. El autoservicio de cuentas registradas queda asociado al REQ-002.

## REQ-008 — Gestión de pagos y señales

**Estado** — Cerrado para la versión actual.

El alcance incluye cobros, señales, devoluciones, saldos pendientes, historial, previsiones, informes por periodo, movimientos de materiales y reparto entre cuenta personal, hogar y fondo del negocio. La pasarela de pago queda fuera del alcance.

### Mejoras futuras

- [ ] Exportar los movimientos a Excel.
- [ ] Permitir corregir o anular movimientos de materiales y repartos conservando el historial de cambios.
- [ ] Configurar porcentajes predeterminados de reparto entre cuenta personal, hogar y fondo del negocio.
- [ ] Incorporar el cierre mensual de cuentas.
