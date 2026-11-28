# Conectar Torre Central

Requiere Node compatible con el proyecto (probado con Node 24). Inicia MySQL, Auth en 8081, Recursos en 8082, Mantenimiento en 8083 y Gateway en 8080. Desde la carpeta que contiene package.json ejecuta npm ci y npm run dev. El frontend ahora usa el Gateway por defecto.

## Configuración
En Windows, si el Gateway está en otra máquina, copia .env.example a .env.local con Copy-Item .env.example .env.local y cambia TORRE_GATEWAY_URL por su URL terminada en /api/v1. Reinicia Vite. Para recuperar la demo original, usa VITE_MODO_DEMO=true. El selector conserva las cuentas originales; en modo conectado escribe la contraseña de la cuenta que exista en Auth.

## Sesión
El navegador consulta /torre-api en su propio origen. Un adaptador Node del frontend reenvía las solicitudes al Gateway. Guarda el JWT en memoria del proceso y entrega una cookie HttpOnly que identifica la sesión. Tras F5 se consulta /usuarios/me. Salir invalida la sesión local. Si expira el JWT o reinicias el proceso Node, vuelve a ingresar. La renovación automática del JWT requiere soporte adicional de Auth.

npm run build genera dist. npm run preview sirve la compilación junto al adaptador para verificarla. Publicar solo dist en un alojamiento estático requiere desplegar el adaptador por separado y enrutar /torre-api hacia él en el mismo origen. Para un despliegue con HTTPS establece TORRE_COOKIE_SECURE=true y conserva el Host público al usar proxy inverso. La implementación en memoria está pensada para un único proceso.

## Comprobación
Con dos sesiones de navegador separadas, reporta una falla como arrendatario, recarga y confirma que sigue abierta su sesión. Como jefe comprueba el folio, asigna y resuelve. Sal y vuelve a cargar para verificar el cierre. El registro público corresponde a arrendatarios. Los roles inactivos, alertas, carga y calendarización conservan el funcionamiento de la maqueta original.
npm test ejecuta Vitest, incluidas pruebas HTTP con un Gateway simulado.
