// Login for chef and owner. Customers never log in.

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");

async function goToMyPage(userId) {
  const { data, error } = await supabaseClient
    .from("staff")
    .select("role")
    .eq("user_id", userId)
    .single();

  if (error || !data) {
    loginMessage.textContent = "This account is not staff. Ask the owner.";
    await supabaseClient.auth.signOut();
    return;
  }

  if (data.role === "owner") {
    window.location.href = "admin.html";
  } else {
    window.location.href = "kitchen.html";
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "Logging in...";

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    loginMessage.textContent = error.message;
    return;
  }

  goToMyPage(data.user.id);
});

// If already logged in, go straight to the right page.
supabaseClient.auth.getSession().then(({ data }) => {
  if (data.session) goToMyPage(data.session.user.id);
});
