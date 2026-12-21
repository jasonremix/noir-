// The one way all pages talk to our own server (/api/…): with a body it is a POST, without one a GET.
// Gives back the JSON answer. If something goes wrong, the error carries a text for visitors: the server's own or,
// if there is no usable answer, `fallback`. Never the browser's own words ("Failed to fetch", "Load failed").
export async function call(url, body, fallback = "Das hat nicht geklappt. Bitte versuch es gleich noch einmal.") {
  let res;
  try {
    res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error(fallback);
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  throw Object.assign(new Error(data.message || fallback), { status: res.status, code: data.error });
}
