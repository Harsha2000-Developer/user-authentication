#!/usr/bin/env bash
# Run from the project root using Git Bash and your configured AWS CLI.
set -euo pipefail
umask 077
export AWS_PAGER=""
AWS_REGION="${AWS_REGION:-us-east-2}"

fail() {
  echo "$1" >&2
  exit 1
}

[[ $# == 2 || ( $# == 3 && $3 == --force ) ]] ||
  fail "Usage: bash env.sh encrypt|decrypt development|staging|production [--force]"

action=$1
environment=$2
encrypted=".env.enc.$environment"

# Confirm these symmetric KMS aliases in each AWS account.
case "$environment" in
  development) key="alias/Development-env" ;;
  staging)     key="alias/Staging-env" ;;
  production)  key="alias/Production-env" ;;
  *) fail "Unknown environment: $environment" ;;
esac

case "$action" in
  encrypt) input=.env; output=$encrypted ;;
  decrypt) input=$encrypted; output=.env ;;
  *) fail "Choose encrypt or decrypt." ;;
esac

[[ -f "$input" && -s "$input" ]] || fail "Missing or empty file: $input"
if [[ -e "$output" && ${3:-} != --force ]]; then
  fail "Refusing to overwrite existing file: $output (use --force)"
fi

case "$action" in
  encrypt)
    aws kms encrypt \
      --region "$AWS_REGION" \
      --key-id "$key" \
      --plaintext "fileb://$input" \
      --query CiphertextBlob \
      --output text |
      base64 --decode > "$output"
    echo "Encrypted $input to $output"
    ;;
  decrypt)
    aws kms decrypt \
      --region "$AWS_REGION" \
      --ciphertext-blob "fileb://$encrypted" \
      --query Plaintext \
      --output text |
      base64 --decode > "$output"
    chmod 600 "$output"
    echo "Decrypted $encrypted to $output"
    ;;
esac