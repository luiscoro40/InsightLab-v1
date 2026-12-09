# InsightLab — seguridad y flujo de aprendizaje

## Backend
El Worker de producción se mantiene como `insightlab-api`. Secretos obligatorios:
- `APP_TOKEN`: código privado del usuario.
- `GEMINI_API_KEY`: clave privada de Gemini.
- `YOUTUBE_API_KEY`: clave privada de YouTube Data API.

No se aceptan llaves de proveedores desde el cliente. El APK solo envía el código privado. `/health`, YouTube y Gemini requieren autenticación. La aplicación mantiene el código de acceso en memoria de sesión y no lo guarda en localStorage.

## Protección de consumo
El Worker usa bindings nativos de Cloudflare: 30 llamadas YouTube/minuto, 4 llamadas IA/minuto y 10 comprobaciones/minuto, con clave lógica del propietario. Además, D1 aplica topes diarios persistentes de 25 búsquedas de YouTube, 300 llamadas totales de YouTube y 25 solicitudes de IA. Los límites nativos por minuto son aproximados por centro de datos; los topes diarios se registran de forma persistente en D1. El siguiente nivel es añadir presupuesto persistente diario y alertas de cuota.

## Investigación viral
Radar Viral combina resultados ordenados por visualizaciones y por fecha reciente. Clasifica usando vistas totales, promedio de vistas/día desde publicación, variación observada entre consultas separadas por 12–36 horas, vistas relativas a suscriptores e interacción pública. La puntuación es un índice comparativo, no una probabilidad de viralidad ni prueba causal.

Las miniaturas de los videos seleccionados se obtienen de hosts oficiales de imágenes de YouTube, se validan en el Worker y se envían a Gemini como imágenes para análisis visual. El analizador no ve el video completo. Las transcripciones de terceros no están disponibles en la API pública normal; el creador puede aportar texto/subtítulos para analizar estructura, ganchos y ritmo.

## Trazabilidad
La salida de Inteligencia Creativa incluye enlaces de referencia, patrones observados, hipótesis y límites. Si el usuario solicita crear un guion sin haber ejecutado antes los análisis, StoryLab ejecuta automáticamente el Analizador y la Inteligencia Creativa. Después recibe ambas salidas junto con la historia personal, las transcripciones aportadas y el historial propio del módulo 5, de modo que el guion puede mostrar de dónde procede cada técnica narrativa. No se copian frases, títulos ni escenas.

## Módulo 5
Guarda un historial local de publicaciones propias y permite comparar resultados. Los datos privados de retención solo se deben incorporar desde la cuenta del propietario mediante YouTube Analytics OAuth. El historial se guarda en la base D1 privada `insightlab-data`, con autenticación obligatoria. Se mantiene una copia local de visualización en el dispositivo.

## Android
Se usa WebViewAssetLoader, se deshabilita el acceso a archivos y contenido, se bloquea contenido mixto y tráfico HTTP claro, y se deshabilitan copias de seguridad de datos de la app.
