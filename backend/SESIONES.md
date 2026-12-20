# Sesiones de HBGDates

En cada instalación, configura `HBG_JWT_KEY` en el entorno de Django o en `backend/.env`. Genera una clave privada distinta por entorno con `python -c "import secrets; print(secrets.token_urlsafe(64))"`. Conserva la misma clave entre reinicios y procesos del mismo entorno. Cambiarla invalida todos los tokens emitidos.

Ejecuta `python manage.py migrate` para crear la tabla de sesiones. Cada inicio crea una sesión de hasta 30 días. El acceso se renueva cada vez que caduca el token de 30 minutos y la aplicación necesita consultar la API.

La opción «Recordarme» elige entre almacenamiento persistente del navegador y almacenamiento de la pestaña. El cierre individual revoca la sesión que acompaña a la petición. El cierre global revoca todas las sesiones de aplicación de esa cuenta. Cambiar la contraseña desde el panel conserva la sesión actual y revoca las demás.

## Mejoras aplazadas del REQ-001

- REQ-001.7 — Valorar el acceso con proveedores externos mediante OAuth 2.0 y OpenID Connect. Google es la primera opción propuesta. Definir la vinculación de cuentas y los permisos de registro junto con el REQ-002.
- Recuperación de contraseña por correo electrónico.

Ambas mejoras quedan fuera del alcance actual del REQ-001.
