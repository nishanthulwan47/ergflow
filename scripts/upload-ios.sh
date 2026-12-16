#!/bin/bash
set -euo pipefail
umask 077
: "${TEAM:?}" "${ISSUER:?}" "${KEY_ID:?}" "${PRIVATE_KEY:?}" "${CERT:?}" "${PASSWORD:?}" "${PROFILE:?}"
[[ $BUILD_NUMBER =~ ^[1-9][0-9]*$ && $TEAM =~ ^[A-Z0-9]{10}$ && $KEY_ID =~ ^[A-Z0-9]+$ ]]
work=$(mktemp -d)
chain="$work/signing.keychain-db"
cleanup() {
  security delete-keychain "$chain" || true
  if [[ -n "${installed:-}" ]]; then rm -f "$installed"; fi
  rm -rf "$work"
}
trap cleanup EXIT
printf '%s' "$PRIVATE_KEY" > "$work/AuthKey_$KEY_ID.p8"
printf '%s' "$CERT" | base64 -D > "$work/distribution.p12"
printf '%s' "$PROFILE" | base64 -D > "$work/profile.mobileprovision"
security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
uuid=$(plutil -extract UUID raw "$work/profile.plist")
[[ $uuid =~ ^[A-Fa-f0-9-]+$ ]]
bundle=com.nishanthulwan.ergflow
[[ $(/usr/libexec/PlistBuddy -c 'Print :Entitlements:application-identifier' "$work/profile.plist") == "$TEAM.$bundle" ]]
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
installed="$profiles/$uuid.mobileprovision"
cp "$work/profile.mobileprovision" "$installed"
pass=$(openssl rand -hex 24)
security create-keychain -p "$pass" "$chain"
security unlock-keychain -p "$pass" "$chain"
security import "$work/distribution.p12" -k "$chain" -P "$PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pass" "$chain"
security list-keychains -d user -s "$chain"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$work/App.xcarchive" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Manual \
  CODE_SIGN_IDENTITY='Apple Distribution' PROVISIONING_PROFILE_SPECIFIER="$uuid" archive
cat > "$work/export.plist" <<PLIST
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>upload</string>
<key>signingStyle</key><string>manual</string>
<key>teamID</key><string>$TEAM</string>
<key>manageAppVersionAndBuildNumber</key><false/>
<key>provisioningProfiles</key><dict><key>$bundle</key><string>$uuid</string></dict>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$work/App.xcarchive" -exportPath "$work/upload" \
  -exportOptionsPlist "$work/export.plist" -authenticationKeyPath "$work/AuthKey_$KEY_ID.p8" \
  -authenticationKeyID "$KEY_ID" -authenticationKeyIssuerID "$ISSUER"
