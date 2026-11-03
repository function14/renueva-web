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
  curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" "$API" -d "{\"rootDirectory\":$1}" \
    | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log('  Root Directory =',JSON.parse(d).rootDirectory))"
}
echo "1/3 Preparando el proyecto..."; raiz null
echo "2/3 Publicando (tarda menos de un minuto)..."
npx -y vercel@latest deploy --prod --yes --scope cenfia 2>&1 | grep -E "Production|rror" | head -3
echo "3/3 Dejando el proyecto como estaba..."; raiz '"cda/cda-web"'
echo "Listo: https://cda-auto-mas.vercel.app"
