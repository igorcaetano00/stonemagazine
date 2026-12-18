// www.stonemagazine.com.br -> stonemagazine.com.br (um único endereço para o Google e as IAs)
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === "www.stonemagazine.com.br") {
    url.hostname = "stonemagazine.com.br";
    return Response.redirect(url.toString(), 301);
  }
  return next();
}
