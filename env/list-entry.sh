#!/bin/sh

# Parse NAME[=required|=optional] from vars.list or secrets.list.
# Blank lines and comments leave LIST_ENTRY_NAME empty.
parse_env_list_entry() {
  LIST_ENTRY_NAME=
  LIST_ENTRY_REQUIREMENT=required

  entry_line="${1%%#*}"
  entry_line="$(printf '%s' "$entry_line" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  [ -n "$entry_line" ] || return 0

  LIST_ENTRY_NAME="${entry_line%%=*}"
  if [ "$entry_line" != "$LIST_ENTRY_NAME" ]; then
    LIST_ENTRY_REQUIREMENT="${entry_line#*=}"
  fi

  case "$LIST_ENTRY_NAME" in
    ''|[0-9]*|*[!A-Za-z0-9_]*)
      echo "Invalid environment variable name in list: $entry_line" >&2
      return 1
      ;;
  esac
  case "$LIST_ENTRY_REQUIREMENT" in
    required|optional) return 0 ;;
    *)
      echo "Invalid requirement in list: $entry_line" >&2
      return 1
      ;;
  esac
}
