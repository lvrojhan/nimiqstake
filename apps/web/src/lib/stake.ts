import HubApi from "@nimiq/hub-api";

const HUB_ENDPOINT = "https://hub.nimiq.com";

let hub: HubApi | null = null;

function getHub(): HubApi {
  if (!hub) {
    hub = new HubApi(HUB_ENDPOINT);
  }
  return hub;
}

export async function stake(amount: number, from: string, to: string) {
  const result = await getHub().checkout({
    appName: "NimiqStake",
    recipient: to,
    value: amount * 100000,
  });

  return result.hash;
}
