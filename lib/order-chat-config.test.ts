// @ts-nocheck
import assert from "node:assert/strict"
import test from "node:test"
import { aiGatewayConfigured, isGatewayAuthOrCreditError } from "./order-chat-config.ts"

function withEnv(values, run) {
  const keys = ["AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN", "VERCEL", "VERCEL_ENV"]
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  for (const key of keys) delete process.env[key]
  Object.assign(process.env, values)
  try {
    return run()
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
}

test("en Vercel la IA está configurada aunque el token no esté en process.env", () => {
  withEnv({}, () => assert.equal(aiGatewayConfigured(), false))
  withEnv({ VERCEL: "1" }, () => assert.equal(aiGatewayConfigured(), true))
  withEnv({ VERCEL_ENV: "preview" }, () => assert.equal(aiGatewayConfigured(), true))
  withEnv({ AI_GATEWAY_API_KEY: "local" }, () => assert.equal(aiGatewayConfigured(), true))
})

test("un error de acceso o de crédito del gateway se reconoce", () => {
  assert.equal(isGatewayAuthOrCreditError({ name: "GatewayAuthenticationError", message: "Invalid OIDC token", statusCode: 401 }), true)
  assert.equal(isGatewayAuthOrCreditError({ message: "insufficient credits" }), true)
  assert.equal(isGatewayAuthOrCreditError({ message: "model not found" }), false)
})
