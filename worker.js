// Cloudflare Worker – Pubwedda proxy
// Routes two actions:
//   { action: 'claude', model, messages }      -> Anthropic Messages API
//   { action: 'places', lat, lon, radius }     -> Google Places (New) Nearby Search
// Secrets required: ANTHROPIC_API_KEY, GOOGLE_PLACES_KEY

const ALLOWED_ORIGINS = [
  'https://jamien-liston.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:5500'
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const corsOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];

    const corsHeaders = {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: corsHeaders });
    }

    try {
      const body = await request.json();
      const action = body.action || 'claude'; // default keeps backward compatibility

      if (action === 'places') {
        return await handlePlaces(body, env, corsHeaders);
      }
      return await handleClaude(body, env, corsHeaders);
    } catch (err) {
      return jsonResponse({ error: err.message }, 500, corsHeaders);
    }
  }
};

// ---- Anthropic proxy ----
async function handleClaude(body, env, corsHeaders) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: body.model || 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: body.messages
    })
  });

  const data = await response.json();
  return jsonResponse(data, response.status, corsHeaders);
}

// ---- Google Places (New) Nearby Search ----
async function handlePlaces(body, env, corsHeaders) {
  const { lat, lon, radius } = body;

  if (typeof lat !== 'number' || typeof lon !== 'number') {
    return jsonResponse({ error: 'lat and lon required as numbers' }, 400, corsHeaders);
  }

  // Field mask controls what's returned (and billing tier). Keep it tight.
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.primaryTypeDisplayName',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.editorialSummary',
    'places.outdoorSeating',
    'places.servesBeer',
    'places.servesWine',
    'places.servesCocktails',
    'places.goodForGroups',
    'places.liveMusic',
    'places.reviews'
  ].join(',');

  const placesRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY,
      'X-Goog-FieldMask': fieldMask
    },
    body: JSON.stringify({
      includedTypes: ['pub', 'bar'],
      maxResultCount: 10,
      rankPreference: 'POPULARITY',
      locationRestriction: {
        circle: {
          center: { latitude: lat, longitude: lon },
          radius: radius || 5000
        }
      }
    })
  });

  const raw = await placesRes.json();

  if (!placesRes.ok) {
    return jsonResponse({ error: 'Places API error', detail: raw }, placesRes.status, corsHeaders);
  }

  // Trim to just what the front end / Claude needs, and condense reviews.
  const venues = (raw.places || []).map(p => ({
    id: p.id,
    name: p.displayName?.text || 'Unknown',
    type: p.primaryTypeDisplayName?.text || '',
    rating: p.rating || null,
    ratingCount: p.userRatingCount || 0,
    priceLevel: p.priceLevel || null,
    summary: p.editorialSummary?.text || '',
    outdoorSeating: p.outdoorSeating ?? null,
    servesBeer: p.servesBeer ?? null,
    servesWine: p.servesWine ?? null,
    servesCocktails: p.servesCocktails ?? null,
    goodForGroups: p.goodForGroups ?? null,
    liveMusic: p.liveMusic ?? null,
    // Keep up to 3 short review snippets for ambiance signal
    reviews: (p.reviews || [])
      .slice(0, 3)
      .map(r => (r.text?.text || '').slice(0, 300))
      .filter(Boolean)
  }));

  return jsonResponse({ venues }, 200, corsHeaders);
}

function jsonResponse(obj, status, corsHeaders) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}
