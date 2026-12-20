import { env } from 'cloudflare:workers';
import { getChatGPTUser, chatGPTSignInPath, chatGPTSignOutPath } from '../../chatgpt-auth';
import { league, report } from '../../../server/league.js';
export const dynamic = 'force-dynamic';

async function requestHandler(request: Request) {
  try {
    const user = await getChatGPTUser();
    const identity = user ? { id: user.userId, email: user.email } : null;
    return await league(request, env.DB, identity, {
      kind: 'hosted',
      signIn: chatGPTSignInPath('/?profile=1'),
      signOut: chatGPTSignOutPath('/')
    });
  } catch (error) { return report(error); }
}
export { requestHandler as GET, requestHandler as POST };
