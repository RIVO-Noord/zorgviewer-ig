#!/usr/bin/env bash
# Builds the IG locally in the docker container (default: zv, see README) from a copy of the repo without the
# local, gitignored input/examples/_* files: the IG Publisher can't exclude files and fails on their duplicate ids.
# The output is copied back to ./output.
set -euo pipefail
container="${1:-zv}"
docker start "$container" > /dev/null
docker exec "$container" bash -c "
    rsync -a --delete --exclude='input/examples/_*' --exclude=/output --exclude=/temp --exclude=/.git /app/ /work/ &&
    cd /work && java -jar input-cache/publisher.jar -ig ig.ini &&
    rsync -a --delete /work/output/ /app/output/"
