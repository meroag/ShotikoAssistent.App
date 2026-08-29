# Shotiko-assistent

Android application for creating and editing electronic waybills (სასაქონლო
ზედნადები) directly against the Georgian Revenue Service (rs.ge).

It is a standalone tool: **no backend, no login, no Mark4 dependency.** The
phone talks to `https://services.rs.ge/WayBillService/WayBillService.asmx`
itself, using an rs.ge *service user* that is configured once in Settings and
can be changed there at any time.

## What the app does

| Screen | Purpose |
| --- | --- |
| **ზედნადებები** (main) | Waybill register with a **date range filter** and a **buyer filter**, pull-to-refresh, running total. |
| **ახალი / რედაქტირება** | **Create and edit** a waybill: buyer, addresses, transport, goods lines, comment. Optionally activate it on save. |
| **პარამეტრები** | rs.ge credentials, defaults for new waybills, local cache management. |

Create and edit are the only write operations. Closing, cancelling, confirming
and invoicing a waybill are deliberately not implemented — do those in the
rs.ge portal.

### Offline catalogues and autocomplete

There is no product or partner database behind the app, so autocomplete is fed
from what the device has already seen:

- every register refresh harvests buyers (name, identification number, last
  delivery address);
- **პარამეტრები → ლოკალური ქეში → rs.ge-დან სინქრონიზაცია** pulls waybills
  *including their goods* for a chosen period and builds the product catalogue
  (name, unit, last price, barcode, VAT type);
- everything used in a waybill saved from the app is ranked higher afterwards.

Suggestions are ordered prefix-match first, then by how often and how recently
an entry was used. The catalogues live in `AsyncStorage` and survive restarts.

## rs.ge integration

The service is a classic ASMX endpoint, so every call is SOAP 1.1 with a
`SOAPAction` header in the `http://tempuri.org/` namespace. The protocol is
described in *"ელექტრონული ზედნადების სერვისის აღწერა"* v4.0.0.3; the field
semantics and the `save_waybill` payload shape here follow the production
Mark4 integration, which rs.ge is known to accept.

Operations used:

| Operation | Used for |
| --- | --- |
| `chek_service_user` | Validating credentials; returns `SELER_UN_ID` needed on save. |
| `get_waybills` | The register on the main screen. |
| `get_waybill_goods_list` | Catalogue sync (register *with* goods). |
| `get_waybill` | Loading one waybill for editing. |
| `save_waybill` | Create and update. |
| `send_waybill` | Activating a saved waybill; returns its official number. |
| `get_name_from_tin` | Filling in a buyer's name from their identification number. |
| `get_waybill_units`, `get_trans_types`, `get_waybill_types`, `get_error_codes` | Cached reference data. |

Two details worth knowing when reading the code:

- **Failures are not SOAP faults.** `save_waybill` answers with
  `RESULT/STATUS`, where `0` means saved and a negative value is an error code.
  `get_error_codes` supplies the Georgian text for those codes and is cached.
- **Optional filter parameters must be omitted, not sent empty.** An empty
  `<buyer_tin/>` makes rs.ge filter on the empty string instead of ignoring the
  filter, so `null` parameters are left out of the envelope entirely.

### Credentials

`su`/`sp` are stored with `react-native-keychain`, which on Android is backed
by the platform keystore. If the keystore refuses to create a key (it happens
on some vendor ROMs) the app falls back to app-private storage and says so in
Settings rather than becoming unusable.

The protocol document publishes `tbilisi` / `123456` as test credentials
against the live service — useful for a first smoke test.

## Building

Requirements: Node 22+, JDK 21, Android SDK (compileSdk 37, build-tools 37,
NDK 27.1.12297006).

```bash
npm install

# Debug build on a connected device or emulator
npm run android

# Release APK -> android/app/build/outputs/apk/release/
npm run build:apk
```

The release build is signed with the debug keystore that ships with the React
Native template. Before distributing the app, generate a real keystore and
point `signingConfigs.release` in `android/app/build.gradle` at it.

Only Android is set up; the iOS project was removed from the template.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # jest
```

The tests cover the parts that are pure logic and would otherwise only fail
against the live service: SOAP envelope construction, response and error
parsing, the `save_waybill` payload, and catalogue ranking.

## Layout

```
src/
  api/rs/       SOAP transport, typed rs.ge operations, waybill XML
  storage/      credentials, settings, buyer/product catalogues, dictionaries
  components/   inputs, autocomplete, pickers, shared UI
  screens/      register, waybill form, settings
  AppContext    credentials + settings + reference data for the whole app
```
