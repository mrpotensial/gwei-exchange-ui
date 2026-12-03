// Same list as the backend `GET /udf/config`. "240" is the 4H interval, the default chart interval.
// The backend answers "Unsupported resolution" for "30" and "1M", so they are not listed.
const SUPPORTED_RESOLUTIONS = ["1", "5", "15", "60", "240", "D", "W"]

export async function GET() {
  return Response.json({
    supported_resolutions: SUPPORTED_RESOLUTIONS,
    supports_marks: false,
    supports_timescale_marks: false,
    supports_time: true,
    supports_search: true,
    supports_group_request: false,
    exchanges: [
      {
        value: "MONAD",
        name: "Monad Exchange",
        desc: "Monad DEX Aggregator"
      }
    ],
    symbols_types: [
      {
        name: "crypto",
        value: "crypto"
      }
    ]
  })
}
