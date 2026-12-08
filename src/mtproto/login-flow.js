import { Api } from "teleproto";
import { computeCheck } from "teleproto/Password.js";
import { createMtprotoClient, connectMtproto, exportSession } from "./client.js";

/**
 * Stateful MTProto login helpers for the local panel.
 */
export async function beginPhoneLogin({ apiId, apiHash, phone }) {
  const client = createMtprotoClient({ apiId, apiHash, session: "" });
  await connectMtproto(client);
  const sent = await client.sendCode({ apiId: Number(apiId), apiHash }, phone);
  return {
    client,
    phone,
    apiId: Number(apiId),
    apiHash: String(apiHash),
    phoneCodeHash: sent.phoneCodeHash,
    isCodeViaApp: sent.isCodeViaApp,
  };
}

export async function completePhoneLogin(pending, { phoneCode, password = "" }) {
  const { client, phone, phoneCodeHash, apiId, apiHash } = pending;
  try {
    await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: phone,
        phoneCodeHash,
        phoneCode: String(phoneCode),
      })
    );
  } catch (err) {
    const needPwd =
      err.errorMessage === "SESSION_PASSWORD_NEEDED" ||
      /SESSION_PASSWORD_NEEDED/i.test(String(err.message || err));
    if (!needPwd) throw err;
    if (!password) {
      const e = new Error("2FA şifresi gerekli");
      e.needPassword = true;
      throw e;
    }
    const pwd = await client.invoke(new Api.account.GetPassword());
    const something = await computeCheck(pwd, password);
    await client.invoke(
      new Api.auth.CheckPassword({ password: something })
    );
  }

  if (!(await client.isUserAuthorized())) {
    throw new Error("Oturum açılamadı (yetkisiz).");
  }

  return {
    session: exportSession(client),
    apiId,
    apiHash,
    phone,
    client,
  };
}
