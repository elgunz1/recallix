export default function passThrough() {
  return;
}

export const config = {
  path: "/api/ai",
  rateLimit: {windowLimit: 18, windowSize: 60, aggregateBy: ["ip", "domain"]},
};
