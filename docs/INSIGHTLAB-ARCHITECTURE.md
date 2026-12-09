# InsightLab — arquitectura de cinco módulos

## Objetivo
Laboratorio de inteligencia creativa multiplataforma. Aprende patrones observables de contenido público y los convierte en experimentos y piezas originales, sin copiar obras ni inventar hechos.

## Módulos
1. **Radar Viral** — descubre y clasifica contenido por tema, plataforma y periodo. Registra URL, fecha, vistas, likes, comentarios y tamaño del canal cuando la fuente lo permite. Toda métrica debe llevar fecha de consulta.
2. **Analizador de Contenido** — estudia gancho, promesa, estructura, ritmo, giros, recursos visuales/narrativos, emoción y llamadas a la conversación. Separa observaciones de hipótesis.
3. **Inteligencia Creativa** — compara piezas y extrae patrones abstractos, con evidencia, confianza y experimentos originales. No reproduce títulos ni guiones.
4. **StoryLab** — convierte materiales reales del creador en guiones, Shorts, TikToks, series y publicaciones. No completa lagunas biográficas con ficción presentada como verdad.
5. **Centro de Resultados** — registra métricas propias aportadas/autorizadas por el usuario, compara periodos y documenta aprendizajes. Retención privada solo con autorización de la cuenta propietaria.

## Límites de datos
- YouTube Data API puede exponer metadatos y estadísticas públicas como vistas, likes y comentarios, sujeto a disponibilidad.
- Retención de audiencia y otras métricas privadas requieren YouTube Analytics API y autorización del propietario del canal.
- No se promete acceso a estadísticas privadas de canales ajenos.
- Estimaciones de RPM deben etiquetarse como estimaciones externas, no como ingresos reales.

## Seguridad
- Las claves de Google Gemini y YouTube deben guardarse como secretos del backend, nunca en APK, HTML, JavaScript ni localStorage. El proveedor de IA de esta versión es Gemini (`gemini-3.8-flash`); Anthropic/Claude queda fuera.
- La app Android solo llama al backend.
- El Worker exige APP_TOKEN en /health, /api/youtube y /api/insight. La aplicación lo solicita al usuario y lo conserva solo en sessionStorage. CORS no es autenticación.
- GEMINI_API_KEY y YOUTUBE_API_KEY son secretos del Worker; el cliente no puede enviarlos.
- Los bindings nativos de Cloudflare limitan llamadas por propietario y centro de costo: IA 4/min, YouTube 30/min, health 10/min. Los límites nativos son aproximados por centro de datos, no un presupuesto diario estricto.
- Los cambios de seguridad y aprendizaje se mantienen en `insightlab-hardening-viral-learning`; no se reemplaza `main` hasta validar APK y flujo.

## Backend existente
Worker `insightlab-api` en Cloudflare. `GET /health` informa si están configurados `GEMINI_API_KEY` y `YOUTUBE_API_KEY`; `POST /api/insight` enruta a Gemini; `GET /api/youtube` enruta a YouTube Data API. Configurar ambos como Secrets desde Cloudflare Dashboard antes de probar. Gemini Free tier está sujeto a modelos elegibles y cuotas variables por proyecto.
