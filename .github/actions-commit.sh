#!/usr/bin/env bash
# Grava as mudanças de content/ no repositório (com nova tentativa em caso de conflito)
set -e
git config user.name "Stone Magazine Robô"
git config user.email "robo@stonemagazine.com.br"
git add content; git add public/assets/fotos 2>/dev/null || true; git add _arquivo/revisao-imagens 2>/dev/null || true
if git diff --cached --quiet; then echo "Nada para gravar."; exit 0; fi
git commit -m "$1"
for i in 1 2 3; do
  git pull --rebase --autostash -X theirs origin "${GITHUB_REF_NAME:-main}" && git push && exit 0
  sleep $((i * 5))
done
exit 1
