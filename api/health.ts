interface Req { method?: string }
interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

export default function handler(req: Req, res: Res) {
  if (req.method !== "GET") {
    res.status(405).setHeader("allow", "GET");
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }
  res.setHeader("content-type", "application/json");
  res.status(200).end(JSON.stringify({ ok: true, service: "gatherly", time: new Date().toISOString() }));
}
