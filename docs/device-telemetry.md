# Device telemetry link

MangroScan now treats a drone as live only when the backend has received fresh
telemetry in the last 30 seconds. The header listens to Supabase Realtime and
switches automatically between **Live** and **Offline**.

## One-time Supabase setup

1. Run `supabase/drone-telemetry.sql` in the project's Supabase SQL editor.
2. Create a long, random device secret named `DRONE_TELEMETRY_KEY` in the
   Supabase Edge Function secrets screen or with the Supabase CLI.
3. Deploy the function with its built-in JWT check disabled because the
   function authenticates hardware using `DRONE_TELEMETRY_KEY`:

   ```sh
   supabase functions deploy drone-telemetry --no-verify-jwt
   ```

Never place `DRONE_TELEMETRY_KEY` in a `VITE_` environment variable or in
browser code.

## Telemetry request

Configure the drone controller, companion computer, or vendor-SDK bridge to
send a `POST` every 5–10 seconds to:

```text
https://<project-ref>.supabase.co/functions/v1/drone-telemetry
```

Send the device secret in the `x-device-key` header and JSON in this shape:

```json
{
  "droneId": "DRN-M350-01",
  "battery": 78,
  "rtkStatus": "fixed",
  "signalStrength": -58,
  "latitude": 9.5969,
  "longitude": 123.1182,
  "altitude": 80.4,
  "speed": 6.2,
  "heading": 143.5,
  "status": "in_flight"
}
```

`droneId` must already exist in the `drones` table. `battery` is required.
The other telemetry fields are optional. Supported RTK values are `fixed`,
`float`, `single`, and `unavailable`.

The vendor-specific bridge is the final hardware step. For example, a DJI,
ArduPilot, or PX4 source must translate its own telemetry messages into the
JSON request above; secrets should remain on that trusted bridge, never in the
MangroScan frontend.
