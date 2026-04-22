-- Medical profile fields on profiles (blood type, sex, height, onboarding completion)

alter table public.profiles
  add column if not exists blood_type text,
  add column if not exists sex text,
  add column if not exists height_cm text,
  add column if not exists medical_onboarding_completed_at timestamptz;

comment on column public.profiles.blood_type is 'e.g. A+, O-';
comment on column public.profiles.sex is 'male | female | other | prefer_not_to_say';
comment on column public.profiles.height_cm is 'Height in centimetres as text';
comment on column public.profiles.medical_onboarding_completed_at is 'Set when user completes or skips post-registration medical setup';
