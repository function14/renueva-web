#!/usr/bin/env bash
# Publica la web y el panel de CDA Auto Más en Vercel (producción: https://cda-auto-mas.vercel.app).
# Uso:  bash publicar.sh
# El proyecto de Vercel tiene Root Directory = cda/cda-web (para las publicaciones desde GitHub);
# con eso puesto la CLI falla al publicar desde esta carpeta, así que se quita un momento y se vuelve a poner.
set -u
cd "$(dirname "$0")"
TOKEN=$(node -e "console.log(require(process.env.APPDATA+'/com.vercel.cli/Data/auth.json').token)")
API="https://api.vercel.com/v9/projects/cda-auto-mas?teamId=team_05c5gscSh8wLBYMUJKduU79t"
raiz() {
  # Hasta 4 intentos: a veces Vercel responde vacío por la conexión.
  for intento in 1 2 3 4; do
    if curl -s -m 30 -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" "$API" -d "{\"rootDirectory\":$1}" \
      | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{let j;try{j=JSON.parse(d)}catch{process.exit(2)}if(j.error){console.log('  Error de Vercel:',j.error.message);process.exit(1)}console.log('  Root Directory =',j.rootDirectory)})"; then
      return 0
    fi
    sleep 3
  done
  echo "  No se pudo cambiar el Root Directory. Pónlo a mano en Vercel > cda-auto-mas > Settings > Build: $1"
  return 1
}
# Si la sesión de Vercel venció, se detiene antes de tocar nada.
if [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" https://api.vercel.com/v2/user)" != "200" ]; then
  echo "La sesión de Vercel venció. Inicia sesión con:  npx vercel login   y vuelve a correr este archivo."
  exit 1
fi
echo "1/3 Preparando el proyecto..."; raiz null || exit 1
echo "2/3 Publicando (tarda menos de un minuto)..."
npx -y vercel@latest deploy --prod --yes --scope cenfia 2>&1 | grep -E "Production|rror" | head -3
echo "3/3 Dejando el proyecto como estaba..."; raiz '"cda/cda-web"'
echo "Listo: https://cda-auto-mas.vercel.app"
