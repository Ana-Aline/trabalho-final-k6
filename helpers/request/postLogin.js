import http from 'k6/http';
const baseUrl = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

function realizarLogin(
  email = __ENV.ECOMMERCE_EMAIL || 'admin@ecommerce.local',
  senha = __ENV.ECOMMERCE_PASSWORD || '123456',
) {
    return http.post(
        `${baseUrl}/auth/login`,
        JSON.stringify({
            email: email,
            password: senha
        }),
        {
            headers: {
                'Content-Type': 'application/json'
            },
            tags: { endpoint: 'login' },
        }
    );
}
export default realizarLogin;
