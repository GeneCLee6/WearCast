import { generateOutfitSuggestion } from '../src/domain/usecases/GenerateOutfitSuggestion.js'
import type { WeatherForecast } from '../src/domain/entities/WeatherForecast.js'
import type { ServerEnv } from './_serverless.js'
import { handleWeatherProxy } from './_weatherProxy.js'

/**
 * The tools the assistant is allowed to call.
 *
 * ---- What "tools" actually are ----
 *
 * The model never runs code and never touches the network. What it can do is *ask*: given a list of
 * function descriptions, it replies with "please call get_forecast with {cityId: '...', days: 3}".
 * Our code runs that function, sends the result back, and the model writes its answer from it.
 *
 * The loop lives in _chatProxy.ts. This file is only the two halves a tool needs:
 *   1. TOOL_DEFINITIONS - what the model is told exists, as JSON Schema.
 *   2. runTool - what actually happens when it asks.
 *
 * ---- Why tools rather than RAG ----
 *
 * The obvious-sounding alternative is to embed the forecast data into a vector database and retrieve
 * relevant chunks. That is the wrong tool here, for two reasons:
 *
 * - Size. Retrieval exists to find a few relevant passages in a corpus too large for the context
 *   window. One city's forecast is a few kilobytes; several cities still fit trivially. There is
 *   nothing to retrieve *from*.
 * - Shape. "Which day next week is coldest" is arithmetic over structured data, not a similarity
 *   search. Retrieval would hand the model a few plausible-looking fragments and it would do the
 *   comparison on partial data - confidently, and wrong.
 *
 * Typed tools returning exact JSON avoid both problems. RAG would earn its place alongside a real
 * text corpus (fabric and layering guidance, say), not alongside numbers.
 *
 * ---- Why the tools run here and not in the browser ----
 *
 * The server already holds the weather credentials and the proxy. Running tools here means one
 * request from the browser instead of a round trip per tool call, and the browser never learns
 * anything it did not already have.
 */

/** JSON Schema descriptions handed to the model. The wording is the model's only documentation. */
export const TOOL_DEFINITIONS = [
  {
    name: 'get_forecast',
    description:
      'Get the weather forecast for one of the user\'s saved cities. Returns current conditions and ' +
      'a day-by-day forecast including high and low temperature, chance of rain, humidity, wind and ' +
      'UV index. Call this before making any claim about temperature, rain or conditions.',
    input_schema: {
      type: 'object' as const,
      properties: {
        cityId: {
          type: 'string',
          description: 'The id of a saved city, exactly as given in the list of saved cities.',
        },
        days: {
          type: 'integer',
          description: 'How many days of forecast to return, from 1 to 10. Defaults to 7.',
        },
      },
      required: ['cityId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_outfit_advice',
    description:
      "Get the app's own outfit advice for a saved city, optionally for a specific day. This is the " +
      'same rule-based advice shown in the interface, so quoting it keeps the assistant and the UI ' +
      'consistent. Use it whenever the user asks what to wear or what to take.',
    input_schema: {
      type: 'object' as const,
      properties: {
        cityId: {
          type: 'string',
          description: 'The id of a saved city, exactly as given in the list of saved cities.',
        },
        date: {
          type: 'string',
          description:
            'Optional ISO date (YYYY-MM-DD) in the city\'s local time. Omit for current conditions.',
        },
      },
      required: ['cityId'],
      additionalProperties: false,
    },
  },
] as const

export interface ToolCity {
  id: string
  nameEn: string
  countryEn: string
  latitude: number
  longitude: number
}

/**
 * Fetch a forecast server-side.
 *
 * This calls handleWeatherProxy in-process rather than over HTTP: it is the same function the
 * browser reaches through /api/weather, so the assistant and the UI cannot drift apart, and the
 * request never leaves the machine.
 */
async function fetchForecast(city: ToolCity, days: number, env: ServerEnv): Promise<Record<string, unknown>> {
  const url =
    `/api/weather?op=forecast&provider=openmeteo&lat=${city.latitude}&lon=${city.longitude}&days=${days}`
  const result = await handleWeatherProxy(url, env)
  if (result.status !== 200) {
    throw new Error(`Could not fetch the forecast for ${city.nameEn}`)
  }
  return result.body as Record<string, unknown>
}

/**
 * Reduce a raw Open-Meteo payload to the fields the model needs.
 *
 * Sending the whole response would work but wastes input tokens on hourly arrays the model rarely
 * uses, and every token is billed on every turn of the tool loop. This keeps a day-level summary,
 * which is the granularity the questions are actually about.
 */
function summariseForecast(raw: Record<string, unknown>, city: ToolCity) {
  const daily = raw.daily as Record<string, unknown[]> | undefined
  const current = raw.current as Record<string, unknown> | undefined

  const days = (daily?.time ?? []).map((date, index) => ({
    date,
    highC: daily?.temperature_2m_max?.[index] ?? null,
    lowC: daily?.temperature_2m_min?.[index] ?? null,
    chanceOfRainPercent: daily?.precipitation_probability_max?.[index] ?? null,
    uvIndex: daily?.uv_index_max?.[index] ?? null,
    humidityPercent: daily?.relative_humidity_2m_mean?.[index] ?? null,
    windMs: daily?.wind_speed_10m_max?.[index] ?? null,
  }))

  return {
    city: `${city.nameEn}, ${city.countryEn}`,
    timezoneOffsetSeconds: raw.utc_offset_seconds ?? null,
    current: current
      ? {
          localTime: current.time ?? null,
          temperatureC: current.temperature_2m ?? null,
          feelsLikeC: current.apparent_temperature ?? null,
          humidityPercent: current.relative_humidity_2m ?? null,
          windMs: current.wind_speed_10m ?? null,
        }
      : null,
    days,
  }
}

/**
 * Build the minimal WeatherForecast that GenerateOutfitSuggestion needs for a given day.
 *
 * The Domain rules only read a handful of fields, so this maps exactly those rather than
 * reconstructing an entire forecast object. Reusing the real use case is the point: the advice the
 * assistant quotes is byte-for-byte the advice the interface shows, because it comes from the same
 * function.
 */
function buildForecastForRules(raw: Record<string, unknown>, cityId: string, dayIndex: number): WeatherForecast {
  const daily = raw.daily as Record<string, unknown[]> | undefined
  const current = raw.current as Record<string, unknown> | undefined
  const number = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined)

  const high = number(daily?.temperature_2m_max?.[dayIndex])
  const low = number(daily?.temperature_2m_min?.[dayIndex])
  // For today the live reading is the honest "current temperature"; for a future day the daily high
  // is the closest thing that exists.
  const temperatureC = dayIndex === 0 ? (number(current?.temperature_2m) ?? high ?? 0) : (high ?? 0)

  return {
    cityId,
    utcOffsetSeconds: number(raw.utc_offset_seconds),
    current: {
      observedAt: Date.now(),
      temperatureC,
      feelsLikeC: dayIndex === 0 ? number(current?.apparent_temperature) : undefined,
      condition: 'unknown',
      conditionText: '',
      precipitationProbability: number(daily?.precipitation_probability_max?.[dayIndex]),
      humidity:
        dayIndex === 0
          ? number(current?.relative_humidity_2m)
          : number(daily?.relative_humidity_2m_mean?.[dayIndex]),
      windSpeedMs:
        dayIndex === 0 ? number(current?.wind_speed_10m) : number(daily?.wind_speed_10m_max?.[dayIndex]),
      uvIndex: number(daily?.uv_index_max?.[dayIndex]),
      isDaytime: current?.is_day !== 0,
    },
    daily:
      high !== undefined && low !== undefined
        ? [
            {
              date: String(daily?.time?.[dayIndex] ?? ''),
              maxTemperatureC: high,
              minTemperatureC: low,
              condition: 'unknown',
              conditionText: '',
              precipitationProbability: number(daily?.precipitation_probability_max?.[dayIndex]),
              uvIndex: number(daily?.uv_index_max?.[dayIndex]),
            },
          ]
        : [],
    hourly: [],
    fetchedAt: Date.now(),
    isStale: false,
  }
}

export interface ToolResult {
  /** Serialised back to the model as the tool_result content */
  content: string
  /** True when the tool could not do its job; the model is told so it can say why */
  isError: boolean
}

/**
 * Execute one tool call.
 *
 * Every failure returns isError rather than throwing: the model should be told "that city is not in
 * the list" so it can say so, instead of the whole request collapsing with a 500.
 */
export async function runTool(
  name: string,
  input: Record<string, unknown>,
  cities: ToolCity[],
  env: ServerEnv,
): Promise<ToolResult> {
  const cityId = typeof input.cityId === 'string' ? input.cityId : ''
  const city = cities.find((candidate) => candidate.id === cityId)
  if (!city) {
    return {
      content: `No saved city has the id "${cityId}". Available ids: ${cities.map((c) => c.id).join(', ')}`,
      isError: true,
    }
  }

  const requestedDays = typeof input.days === 'number' ? input.days : 7
  const days = Math.min(Math.max(Math.round(requestedDays), 1), 10)

  try {
    const raw = await fetchForecast(city, days, env)

    if (name === 'get_forecast') {
      return { content: JSON.stringify(summariseForecast(raw, city)), isError: false }
    }

    if (name === 'get_outfit_advice') {
      const daily = raw.daily as Record<string, unknown[]> | undefined
      const dates = (daily?.time ?? []).map(String)
      const requestedDate = typeof input.date === 'string' ? input.date : undefined
      const dayIndex = requestedDate ? dates.indexOf(requestedDate) : 0

      if (dayIndex < 0) {
        return {
          content: `No forecast for ${requestedDate} in ${city.nameEn}. Available dates: ${dates.join(', ')}`,
          isError: true,
        }
      }

      const suggestion = generateOutfitSuggestion(buildForecastForRules(raw, city.id, dayIndex))
      return {
        content: JSON.stringify({
          city: city.nameEn,
          date: dates[dayIndex] ?? null,
          // reasonCode is included so the model can explain *why* a piece of advice appears, rather
          // than only repeating the sentence
          advice: suggestion.items.map((item) => ({ text: item.text, reason: item.reasonCode })),
        }),
        isError: false,
      }
    }

    return { content: `Unknown tool: ${name}`, isError: true }
  } catch (error) {
    return {
      content: error instanceof Error ? error.message : 'The tool failed for an unknown reason',
      isError: true,
    }
  }
}
