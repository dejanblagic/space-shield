import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Register = () => {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    companyName: '',
    satelliteName: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await register(
      formData.email,
      formData.password,
      formData.companyName,
      formData.satelliteName
    );
    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.error);
    }
    setLoading(false);
  };

  const inputClass =
    'block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:border-white/[0.08] dark:bg-[#050505] dark:text-white dark:placeholder-zinc-600 dark:focus:border-accent dark:focus:ring-accent';

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-sm space-y-8">
        <div>
          <h2 className="text-xl font-bold uppercase tracking-wider text-zinc-900 dark:text-white text-center">
            Create Account
          </h2>
          <p className="mt-2 text-center text-xs text-zinc-500">
            Or{' '}
            <Link
              to="/login"
              className="text-cyan-600 hover:text-cyan-500 dark:text-accent dark:hover:text-accent-light transition-colors"
            >
              sign in to existing account
            </Link>
          </p>
        </div>
        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </div>
          )}
          <div className="space-y-3">
            {[
              { id: 'email', name: 'email', type: 'email', label: 'Email', placeholder: 'you@company.com', required: true, autoComplete: 'email' },
              { id: 'password', name: 'password', type: 'password', label: 'Password', placeholder: 'Min 6 characters', required: true, autoComplete: 'new-password', minLength: 6 },
              { id: 'companyName', name: 'companyName', type: 'text', label: 'Company', placeholder: 'Your company name', required: true },
              { id: 'satelliteName', name: 'satelliteName', type: 'text', label: 'Satellite (optional)', placeholder: 'Satellite name' },
            ].map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className="block text-[10px] font-medium uppercase tracking-wider text-zinc-400 mb-1.5 dark:text-zinc-500">
                  {field.label}
                </label>
                <input
                  id={field.id}
                  name={field.name}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  required={field.required}
                  minLength={field.minLength}
                  className={inputClass}
                  placeholder={field.placeholder}
                  value={formData[field.name]}
                  onChange={handleChange}
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full justify-center rounded-md bg-cyan-600 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 focus:ring-offset-white disabled:opacity-50 transition-colors dark:bg-accent dark:text-black dark:hover:bg-accent-light dark:focus:ring-accent dark:focus:ring-offset-black"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Register;
