#!/bin/sh
# Starts MariaDB in containers, one after another, and runs the live tests on each. What processes do at the same time
# can only be tested on a real database.
set -eu
for version in 10.11 11.4 11.8 12.3; do
  container="$(docker run --detach --rm --env MARIADB_ROOT_PASSWORD=gimble --env MARIADB_DATABASE=gimble --publish 127.0.0.1::3306 "mariadb:$version")"
  trap 'docker stop "$container" >/dev/null' EXIT
  # A new container starts the server twice. The first one, which makes the database, takes no connection by network.
  until docker exec "$container" mariadb --host=127.0.0.1 --user=root --password=gimble --execute='SELECT 1' gimble >/dev/null 2>&1; do sleep 1; done
  GIMBLE_MARIADB_URL="mariadb://root:gimble@$(docker port "$container" 3306)/gimble" npm run test:live
  docker stop "$container" >/dev/null
  trap - EXIT
done
