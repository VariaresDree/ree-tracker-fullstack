// src/pages/Login.jsx
import { useState } from 'react';
import { DISPLAY_NAME_MAX } from '@ree/shared';
import { useAuth } from '../contexts/AuthContext';
import { Button, FormField, Input, Logo } from '../components/ui';
import { Eye, EyeOff } from '../components/ui/icons';
import toast from 'react-hot-toast';
import { authErrorMessage } from '../utils/authErrors';
import { sharedLinkOpens } from '../utils/sharedLink';

export default function Login() {
    const { login, register, resetPassword } = useAuth();
    const [isRegistering, setIsRegistering] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);
    // The address is kept through sign-in, so the link opens by itself after it.
    const [opens] = useState(() => sharedLinkOpens());

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (isRegistering) {
                await register(email, password, name);
                toast.success("Account created.");
            } else {
                await login(email, password);
                toast.success("Signed in.");
            }
        } catch (err) {
            setError(authErrorMessage(err, isRegistering ? 'register' : 'sign-in'));
        }
        setLoading(false);
    };

    // Emails a reset link to the address typed above. Firebase doesn't reveal
    // whether an account exists for it, so neither does the message.
    const handleForgot = async () => {
        setError('');
        if (!email.trim()) {
            setError('Enter your email above, then tap “Forgot password?” again.');
            return;
        }
        setSendingReset(true);
        try {
            await resetPassword(email.trim());
            toast.success('If an account exists for that email, a reset link is on its way.');
        } catch (err) {
            setError(authErrorMessage(err, 'reset'));
        } finally {
            setSendingReset(false);
        }
    };

    return (
        // The page's glow and texture (index.css, per theme) show around the card.
        <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden page-fade-in">

            <div className="w-full max-w-md p-8 bg-surface border border-border rounded-[var(--radius-xl)] elevate-3 relative z-10">
                <div className="text-center mb-8">
                    <Logo decorative size={76} className="mx-auto mb-4" />
                    <h1 className="text-display text-3xl text-textMain tracking-tight mb-2">
                        REE<span className="text-[var(--accent-text)]">.ai</span> Core
                    </h1>
                    <p className="text-sm text-muted2 leading-relaxed">
                        {isRegistering
                            ? "Create your profile to start tracking your board-exam readiness."
                            : "Sign in to continue your board-exam prep."}
                    </p>
                    {opens && (
                        <p className="mt-3 text-sm font-medium text-textMain">
                            This link opens {opens}. {isRegistering ? 'Create an account' : 'Sign in'} and you’ll go straight to it.
                        </p>
                    )}
                </div>

                {error && (
                    <div
                        role="alert"
                        className="mb-6 p-3 border text-xs font-bold rounded-[var(--radius-default)] text-center"
                        style={{
                            background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)',
                            borderColor: 'color-mix(in srgb, var(--accent-danger) 30%, transparent)',
                            color: 'var(--accent-danger)',
                        }}
                    >
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                    {isRegistering && (
                        <FormField label="Display name" className="animate-in fade-in slide-in-from-top-2">
                            <Input required type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} placeholder="e.g. Engr. Cruz" autoComplete="name" />
                        </FormField>
                    )}
                    <FormField label="Email address">
                        <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
                    </FormField>
                    <FormField label="Password">
                        {({ id, ...a11y }) => (
                            <div className="relative">
                                <Input
                                    id={id}
                                    {...a11y}
                                    required
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    autoComplete={isRegistering ? 'new-password' : 'current-password'}
                                    className="pr-11"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-[var(--radius-sm)] text-muted hover:text-textMain transition-colors cursor-pointer touch-target inline-flex items-center justify-center"
                                >
                                    {showPassword
                                        ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
                                        : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                                </button>
                            </div>
                        )}
                    </FormField>

                    {!isRegistering && (
                        <Button type="button" variant="ghost" size="sm" onClick={handleForgot} loading={sendingReset} disabled={sendingReset} className="self-end -mt-2 text-muted2 hover:text-textMain">
                            Forgot password?
                        </Button>
                    )}

                    <Button type="submit" size="lg" fullWidth loading={loading} disabled={loading} className="mt-2">
                        {isRegistering ? 'Create account' : 'Sign in'}
                    </Button>
                </form>

                {/* A button, not faint text: someone new, sent here by a classmate, has to find it. */}
                <div className="mt-6 pt-6 border-t border-border flex flex-col gap-3 text-center">
                    <p id="other-way" className="text-sm text-muted2">{isRegistering ? 'Already have an account?' : 'New here?'}</p>
                    <Button variant="secondary" fullWidth aria-describedby="other-way" onClick={() => { setIsRegistering(!isRegistering); setError(''); }}>
                        {isRegistering ? 'Sign in instead' : 'Create an account'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
