#!/usr/bin/env bash
# Publica la web y el panel de renueva.com en Vercel (producción: https://cda-auto-mas.vercel.app).
# Uso:  bash publicar.sh   (desde cualquier carpeta)
# El proyecto ya vive en su propio repositorio (renueva-web), así que se publica directo desde esta carpeta.
set -u
cd "$(dirname "$0")"
TOKEN=$(node -e "console.log(require(process.env.APPDATA+'/com.vercel.cli/Data/auth.json').token)" 2>/dev/null)
# Si la sesión de Vercel venció, se detiene antes de tocar nada.
if [ -z "$TOKEN" ] || [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" https://api.vercel.com/v2/user)" != "200" ]; then
  echo "La sesión de Vercel venció. Inicia sesión con:  npx vercel login   y vuelve a correr este archivo."
  exit 1
fi
echo "Publicando (tarda menos de un minuto)..."
npx -y vercel@latest deploy --prod --yes --scope cenfia 2>&1 | grep -E "Production|rror" | head -3
echo "Listo: https://cda-auto-mas.vercel.app"
