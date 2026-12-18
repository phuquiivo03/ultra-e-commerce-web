import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { loadLocalTypeScript } from "./load-typescript.mjs";

const directory = new URL("../public/data/locations/", import.meta.url);
const readJson = async (path) =>
  JSON.parse(await readFile(new URL(path, directory), "utf8"));
const locations = loadLocalTypeScript("src/lib/locations.ts");
const { formatDeliveryAddress } = loadLocalTypeScript("src/lib/delivery-address.ts");

test("order addresses display province names for every shipping region alias", async () => {
  for (const province of await readJson("provinces.json")) {
    for (const region of [locations.provinceCityId(province), String(province.code).padStart(2, "0"), province.codename, province.name]) {
      assert.equal(formatDeliveryAddress(`12 Đường số 4, Phường kiểm thử, ${region}`), `12 Đường số 4, Phường kiểm thử, ${province.name}`);
      assert.equal(formatDeliveryAddress(`***, ${region}`), `***, ${province.name}`);
    }
  }
  for (const address of ["", "12 Đường số 4", "12 Đường số 4, tỉnh chưa xác định", "12 Đường số 4, 999", "12 Lê Lợi, TP. Hồ Chí Minh"])
    assert.equal(formatDeliveryAddress(address), address);
});

test("the complete two-level address directory has one ward file per province and unique codes", async () => {
  const provinces = await readJson("provinces.json");
  assert.equal(provinces.length, 34);
  assert.equal(
    new Set(provinces.map((province) => province.code)).size,
    provinces.length,
  );
  assert.deepEqual(
    (await readdir(new URL("wards/", directory))).sort(),
    provinces.map((province) => `${province.code}.json`).sort(),
  );
  const wardCodes = new Set();
  for (const province of provinces) {
    assert.ok(province.name && province.codename);
    assert.equal(
      province.wards,
      undefined,
      "province list must not preload wards",
    );
    const wards = await readJson(`wards/${province.code}.json`);
    assert.ok(wards.length > 0);
    for (const ward of wards) {
      assert.equal(ward.province_code, province.code);
      assert.ok(Number.isInteger(ward.code) && ward.code > 0);
      assert.ok(ward.name && ward.codename);
      assert.equal(
        wardCodes.has(ward.code),
        false,
        `duplicate ward ${ward.code}`,
      );
      wardCodes.add(ward.code);
    }
  }
  assert.ok(wardCodes.size >= 3300);
  const hcm = await readJson("wards/79.json");
  assert.ok(hcm.some((ward) => ward.name === "Phường Thủ Dầu Một"));
  assert.ok(hcm.some((ward) => ward.name === "Phường Sài Gòn"));
});

test("address loading deduplicates requests, retries failures and only loads the requested province", async (t) => {
  const requests = [];
  let fail = true;
  t.mock.method(globalThis, "fetch", async (path) => {
    requests.push(path);
    if (fail) return new Response("unavailable", { status: 503 });
    return new Response(
      await readFile(new URL(`../public${path}`, import.meta.url)),
    );
  });
  await assert.rejects(locations.loadProvinces(), /tỉnh \/ thành phố/);
  fail = false;
  const [first, second] = await Promise.all([
    locations.loadProvinces(),
    locations.loadProvinces(),
  ]);
  assert.equal(first, second);
  assert.deepEqual(requests, [
    "/data/locations/provinces.json",
    "/data/locations/provinces.json",
  ]);
  fail = true;
  await assert.rejects(locations.loadWards(79), /phường \/ xã/);
  fail = false;
  const [wards, sameWards] = await Promise.all([
    locations.loadWards(79),
    locations.loadWards(79),
  ]);
  assert.equal(wards, sameWards);
  assert.ok(wards.every((ward) => ward.province_code === 79));
  assert.equal(await locations.loadWards(79), wards);
  assert.deepEqual(requests.slice(2), [
    "/data/locations/wards/79.json",
    "/data/locations/wards/79.json",
  ]);
});

test("API province codes remain compatible with existing shipping regions", async () => {
  const provinces = await readJson("provinces.json");
  const hcm = provinces.find((province) => province.code === 79);
  const hanoi = provinces.find((province) => province.code === 1);
  const caoBang = provinces.find((province) => province.code === 4);
  assert.equal(locations.provinceCityId(hcm), "hcm");
  assert.equal(locations.provinceCityId(hanoi), "hanoi");
  assert.equal(locations.provinceCityId(caoBang), "4");
  for (const region of ["hcm", "79", "ho_chi_minh", "Thành phố Hồ Chí Minh"])
    assert.equal(locations.shippingRegion(hcm, [region]), region);
  assert.equal(locations.shippingRegion(hanoi, ["01"]), "01");
  assert.equal(locations.shippingRegion(caoBang, ["hcm", "hanoi"]), undefined);
  assert.equal(locations.shippingRegion(undefined, ["hcm"]), undefined);
});
