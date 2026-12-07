// Authorization happens on the server for every request. Replace the cookie check
// with your auth library's session validation.
export default defineEventHandler((event) => {
  const session = getCookie(event, "session");
  if (!session) throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  return { user: "example" };
});
