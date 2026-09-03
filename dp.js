// Red Pulse - Supabase & LocalStorage Fallback Database Layer

let supabase = null;

// Initial Seed Data (used for Mock mode and LocalStorage fallback)
const MOCK_HOSPITALS = [
  { id: 'hosp-1', name: 'St. Mary Memorial Hospital', address: '742 Crimson Ave, Central City', phone: '+1 (555) 123-4567', latitude: 40.7128, longitude: -74.0060 },
  { id: 'hosp-2', name: 'Red Cross Blood Center', address: '100 Pulse Blvd, Downtown', phone: '+1 (555) 987-6543', latitude: 40.7250, longitude: -73.9980 },
  { id: 'hosp-3', name: 'City General Clinic', address: '321 Health Way, North District', phone: '+1 (555) 456-7890', latitude: 40.7484, longitude: -73.9857 },
  { id: 'hosp-4', name: 'Lifesaver Mercy Hospital', address: '88 Hope Road, Southside', phone: '+1 (555) 321-0987', latitude: 40.6900, longitude: -74.0200 }
];

const MOCK_PROFILES = [
  { id: 'user-donor', email: 'donor@redpulse.org', password: 'password123', full_name: 'Alex Mercer', role: 'donor', blood_type: 'O-', phone: '+1 (555) 555-0199', location: 'Downtown', created_at: new Date(2026, 1, 10).toISOString() },
  { id: 'user-hospital', email: 'hospital@redpulse.org', password: 'password123', full_name: 'Dr. Helen Vance', role: 'hospital', blood_type: 'AB+', phone: '+1 (555) 555-0244', location: 'Central City', created_at: new Date(2026, 2, 5).toISOString(), hospital_id: 'hosp-1' },
  { id: 'user-doctor', email: 'doctor@redpulse.org', password: 'password123', full_name: 'Chief Dr. Sarah Collins', role: 'doctor', blood_type: 'A+', phone: '+1 (555) 555-0377', location: 'North District', created_at: new Date(2026, 0, 15).toISOString() },
  // Additional donors
  { id: 'donor-1', email: 'sam@example.com', full_name: 'Sam Wilson', role: 'donor', blood_type: 'A+', phone: '+1 (555) 444-1234', location: 'Central City', created_at: new Date(2026, 4, 12).toISOString(), last_donation: '2026-06-15' },
  { id: 'donor-2', email: 'lisa@example.com', full_name: 'Lisa Kudrow', role: 'donor', blood_type: 'B-', phone: '+1 (555) 444-5678', location: 'Downtown', created_at: new Date(2026, 5, 20).toISOString(), last_donation: '2026-05-10' },
  { id: 'donor-3', email: 'marcus@example.com', full_name: 'Marcus Aurelius', role: 'donor', blood_type: 'O+', phone: '+1 (555) 444-9012', location: 'Southside', created_at: new Date(2026, 3, 22).toISOString(), last_donation: null }
];

const MOCK_STOCK = [
  // h1
  { id: 's-1', hospital_id: 'hosp-1', blood_type: 'A+', units: 15, last_updated: new Date().toISOString() },
  { id: 's-2', hospital_id: 'hosp-1', blood_type: 'O-', units: 5, last_updated: new Date().toISOString() },
  { id: 's-3', hospital_id: 'hosp-1', blood_type: 'B+', units: 8, last_updated: new Date().toISOString() },
  { id: 's-4', hospital_id: 'hosp-1', blood_type: 'AB-', units: 2, last_updated: new Date().toISOString() },
  // h2
  { id: 's-5', hospital_id: 'hosp-2', blood_type: 'O+', units: 35, last_updated: new Date().toISOString() },
  { id: 's-6', hospital_id: 'hosp-2', blood_type: 'A-', units: 12, last_updated: new Date().toISOString() },
  { id: 's-7', hospital_id: 'hosp-2', blood_type: 'B-', units: 6, last_updated: new Date().toISOString() },
  { id: 's-8', hospital_id: 'hosp-2', blood_type: 'AB+', units: 10, last_updated: new Date().toISOString() },
  // h3
  { id: 's-9', hospital_id: 'hosp-3', blood_type: 'A+', units: 9, last_updated: new Date().toISOString() },
  { id: 's-10', hospital_id: 'hosp-3', blood_type: 'O+', units: 14, last_updated: new Date().toISOString() },
  { id: 's-11', hospital_id: 'hosp-3', blood_type: 'B+', units: 5, last_updated: new Date().toISOString() },
  // h4
  { id: 's-12', hospital_id: 'hosp-4', blood_type: 'O-', units: 8, last_updated: new Date().toISOString() },
  { id: 's-13', hospital_id: 'hosp-4', blood_type: 'AB-', units: 4, last_updated: new Date().toISOString() },
  { id: 's-14', hospital_id: 'hosp-4', blood_type: 'B-', units: 3, last_updated: new Date().toISOString() }
];

const MOCK_REQUESTS = [
  {
    id: 'req-1',
    requester_id: 'user-hospital',
    requester_type: 'hospital',
    requester_name: 'St. Mary Memorial Hospital',
    blood_type: 'O-',
    units_needed: 10,
    units_fulfilled: 4,
    urgency: 'critical',
    status: 'pending',
    location: '742 Crimson Ave, Central City',
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString() // 2 hours ago
  },
  {
    id: 'req-2',
    requester_id: 'donor-2',
    requester_type: 'donor',
    requester_name: 'Lisa Kudrow (Emergency)',
    blood_type: 'B-',
    units_needed: 3,
    units_fulfilled: 3,
    urgency: 'urgent',
    status: 'fulfilled',
    location: 'City General Clinic, Ward C',
    created_at: new Date(Date.now() - 1000 * 60 * 600).toISOString() // 10 hours ago
  },
  {
    id: 'req-3',
    requester_id: 'user-hospital',
    requester_type: 'hospital',
    requester_name: 'Lifesaver Mercy Hospital',
    blood_type: 'AB-',
    units_needed: 5,
    units_fulfilled: 0,
    urgency: 'normal',
    status: 'pending',
    location: '88 Hope Road, Southside',
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString() // 30 min ago
  }
];

const MOCK_DONATIONS = [
  { id: 'don-1', donor_id: 'user-donor', hospital_id: 'hosp-2', blood_type: 'O-', units: 1, donation_date: '2026-04-10', status: 'completed', created_at: new Date().toISOString() },
  { id: 'don-2', donor_id: 'user-donor', hospital_id: 'hosp-1', blood_type: 'O-', units: 1, donation_date: '2026-06-08', status: 'completed', created_at: new Date().toISOString() },
  { id: 'don-3', donor_id: 'donor-1', hospital_id: 'hosp-1', blood_type: 'A+', units: 1, donation_date: '2026-06-15', status: 'completed', created_at: new Date().toISOString() },
  { id: 'don-4', donor_id: 'donor-2', hospital_id: 'hosp-3', blood_type: 'B-', units: 1, donation_date: '2026-05-10', status: 'completed', created_at: new Date().toISOString() }
];

// Helper to initialize LocalStorage if empty
function setupLocalStorage() {
  if (!localStorage.getItem('rp_hospitals')) {
    localStorage.setItem('rp_hospitals', JSON.stringify(MOCK_HOSPITALS));
  }
  if (!localStorage.getItem('rp_profiles')) {
    localStorage.setItem('rp_profiles', JSON.stringify(MOCK_PROFILES));
  }
  if (!localStorage.getItem('rp_stock')) {
    localStorage.setItem('rp_stock', JSON.stringify(MOCK_STOCK));
  }
  if (!localStorage.getItem('rp_requests')) {
    localStorage.setItem('rp_requests', JSON.stringify(MOCK_REQUESTS));
  }
  if (!localStorage.getItem('rp_donations')) {
    localStorage.setItem('rp_donations', JSON.stringify(MOCK_DONATIONS));
  }
}

// Read local database
function getLocal(key) {
  setupLocalStorage();
  return JSON.parse(localStorage.getItem(key));
}

// Write local database
function setLocal(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

// Load Supabase SDK dynamically if credentials exist
export async function initializeDatabase() {
  const url = localStorage.getItem('rp_sb_url');
  const key = localStorage.getItem('rp_sb_key');

  if (url && key) {
    try {
      // Dynamic import of Supabase ES module CDN
      const module = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      supabase = module.createClient(url, key);
      console.log('Supabase successfully initialized.');
      return { success: true, mode: 'supabase' };
    } catch (e) {
      console.warn('Failed to load Supabase module. Falling back to local storage mock.', e);
      supabase = null;
    }
  }
  
  setupLocalStorage();
  console.log('LocalStorage Mock database active.');
  return { success: true, mode: MOCK_PROFILES[0] ? 'mock' : 'empty-mock' };
}

// Reset Supabase credentials
export function disconnectSupabase() {
  localStorage.removeItem('rp_sb_url');
  localStorage.removeItem('rp_sb_key');
  supabase = null;
  setupLocalStorage();
}

// Check database mode
export function getDbMode() {
  return supabase ? 'Supabase Connection Active' : 'Mock Database Active';
}

/* ==========================================================
   AUTHENTICATION API
   ========================================================== */

export async function signIn(email, password) {
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    
    // Fetch profile
    const { data: profile, error: profError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();
    if (profError) throw profError;
    
    sessionStorage.setItem('rp_current_user', JSON.stringify(profile));
    return profile;
  } else {
    // Local storage login check
    const profiles = getLocal('rp_profiles');
    const user = profiles.find(p => p.email.toLowerCase() === email.toLowerCase());
    
    if (!user) {
      throw new Error('User not found.');
    }
    if (user.password && user.password !== password) {
      throw new Error('Incorrect email or password.');
    }
    // Existing demo data created before password support uses the demo password.
    if (!user.password && password !== 'password123') {
      throw new Error('Incorrect email or password.');
    }
    sessionStorage.setItem('rp_current_user', JSON.stringify(user));
    return user;
  }
}

export async function signUp(userData) {
  const { email, password, name, role, bloodGroup, phone, location } = userData;

  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          role: role,
          blood_type: bloodGroup,
          phone: phone,
          location: location
        }
      }
    });
    if (error) throw error;

    // Supabase will trigger handle_new_user which writes to public.profiles.
    // However, if triggers take a sec, we return a structural placeholder.
    const newProfile = {
      id: data.user.id,
      email,
      full_name: name,
      role,
      blood_type: bloodGroup,
      phone,
      location,
      created_at: new Date().toISOString(),
      email_verification_required: !data.session
    };
    return newProfile;


  } else {
    const profiles = getLocal('rp_profiles');
    
    if (profiles.some(p => p.email.toLowerCase() === email.toLowerCase())) {
      throw new Error('User email already exists.');
    }

    const newId = 'user-' + Math.random().toString(36).substr(2, 9);
    const newProfile = {
      id: newId,
      email,
      password,
      full_name: name,
      role,
      blood_type: bloodGroup,
      phone,
      location,
      created_at: new Date().toISOString()
    };

    // If role is hospital, hook them to a random hospital for demo purposes
    if (role === 'hospital') {
      const hospitals = getLocal('rp_hospitals');
      newProfile.hospital_id = hospitals[Math.floor(Math.random() * hospitals.length)].id;
    }

    profiles.push(newProfile);
    setLocal('rp_profiles', profiles);
    return newProfile;
  }
}

export function getCurrentUser() {
  const sessionUser = sessionStorage.getItem('rp_current_user');
  return sessionUser ? JSON.parse(sessionUser) : null;
}

export async function signOutUser() {
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
  sessionStorage.removeItem('rp_current_user');
}

/* ==========================================================
   PROFILES & DONORS API
   ========================================================== */

export async function getDonors() {
  if (supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'donor');
    if (error) throw error;
    return data;
  } else {
    const profiles = getLocal('rp_profiles');
    return profiles.filter(p => p.role === 'donor');
  }
}

export async function updateProfile(profileData) {
  const currentUser = getCurrentUser();
  if (!currentUser) throw new Error('Not logged in.');

  if (supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: profileData.full_name,
        phone: profileData.phone,
        location: profileData.location
      })
      .eq('id', currentUser.id)
      .select()
      .single();
    if (error) throw error;
    sessionStorage.setItem('rp_current_user', JSON.stringify(data));
    return data;
  } else {
    const profiles = getLocal('rp_profiles');
    const idx = profiles.findIndex(p => p.id === currentUser.id);
    if (idx === -1) throw new Error('Profile not found.');

    profiles[idx] = {
      ...profiles[idx],
      full_name: profileData.full_name,
      phone: profileData.phone,
      location: profileData.location
    };
    
    setLocal('rp_profiles', profiles);
    sessionStorage.setItem('rp_current_user', JSON.stringify(profiles[idx]));
    return profiles[idx];
  }
}

/* ==========================================================
   HOSPITALS API
   ========================================================== */

export async function getHospitals() {
  if (supabase) {
    const { data, error } = await supabase
      .from('hospitals')
      .select('*');
    if (error) throw error;
    return data;
  } else {
    return getLocal('rp_hospitals');
  }
}

/* ==========================================================
   BLOOD STOCK API
   ========================================================== */

export async function getBloodStock() {
  if (supabase) {
    const { data, error } = await supabase
      .from('blood_stock')
      .select(`
        id,
        hospital_id,
        blood_type,
        units,
        last_updated,
        hospitals (name)
      `);
    if (error) throw error;
    
    // Format to make it match local storage structure
    return data.map(item => ({
      ...item,
      hospital_name: item.hospitals ? item.hospitals.name : 'Unknown Hospital'
    }));
  } else {
    const stocks = getLocal('rp_stock');
    const hospitals = getLocal('rp_hospitals');
    
    return stocks.map(stock => {
      const h = hospitals.find(hospital => hospital.id === stock.hospital_id);
      return {
        ...stock,
        hospital_name: h ? h.name : 'Unknown Hospital'
      };
    });
  }
}

export async function updateStock(hospitalId, bloodType, units) {
  if (supabase) {
    const { data, error } = await supabase
      .from('blood_stock')
      .upsert({
        hospital_id: hospitalId,
        blood_type: bloodType,
        units: parseInt(units),
        last_updated: new Date().toISOString()
      }, { onConflict: 'hospital_id, blood_type' })
      .select();
    if (error) throw error;
    return data;
  } else {
    const stocks = getLocal('rp_stock');
    const itemIdx = stocks.findIndex(s => s.hospital_id === hospitalId && s.blood_type === bloodType);
    
    if (itemIdx > -1) {
      stocks[itemIdx].units = parseInt(units);
      stocks[itemIdx].last_updated = new Date().toISOString();
    } else {
      stocks.push({
        id: 's-' + Math.random().toString(36).substr(2, 9),
        hospital_id: hospitalId,
        blood_type: bloodType,
        units: parseInt(units),
        last_updated: new Date().toISOString()
      });
    }
    
    setLocal('rp_stock', stocks);
    return true;
  }
}

/* ==========================================================
   BLOOD REQUESTS API
   ========================================================== */

export async function getBloodRequests() {
  if (supabase) {
    const { data, error } = await supabase
      .from('blood_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  } else {
    return getLocal('rp_requests').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
}

export async function createBloodRequest(requestData) {
  const currentUser = getCurrentUser();
  if (!currentUser) throw new Error('Must be logged in to create requests');

  const { blood_type, units_needed, urgency, location } = requestData;
  const isHospital = currentUser.role === 'hospital';

  if (supabase) {
    const { data, error } = await supabase
      .from('blood_requests')
      .insert({
        requester_id: currentUser.id,
        requester_type: isHospital ? 'hospital' : 'donor',
        requester_name: currentUser.full_name + (isHospital ? ' (Staff)' : ''),
        blood_type,
        units_needed,
        urgency,
        status: 'pending',
        location
      })
      .select();
    if (error) throw error;
    return data[0];
  } else {
    const requests = getLocal('rp_requests');
    const newReq = {
      id: 'req-' + Math.random().toString(36).substr(2, 9),
      requester_id: currentUser.id,
      requester_type: isHospital ? 'hospital' : 'donor',
      requester_name: currentUser.full_name + (isHospital ? ' (Staff)' : ''),
      blood_type,
      units_needed: parseInt(units_needed),
      units_fulfilled: 0,
      urgency,
      status: 'pending',
      location,
      created_at: new Date().toISOString()
    };

    requests.push(newReq);
    setLocal('rp_requests', requests);
    return newReq;
  }
}

export async function respondToRequest(requestId, hospitalId, unitsToDispatch) {
  if (supabase) {
    // 1. Fetch request to confirm blood type
    const { data: req, error: reqErr } = await supabase
      .from('blood_requests')
      .select('*')
      .eq('id', requestId)
      .single();
    if (reqErr) throw reqErr;

    // 2. Fetch stock to ensure enough units exist
    const { data: stock, error: stockErr } = await supabase
      .from('blood_stock')
      .select('*')
      .eq('hospital_id', hospitalId)
      .eq('blood_type', req.blood_type)
      .single();
    if (stockErr) throw stockErr;

    if (!stock || stock.units < unitsToDispatch) {
      throw new Error(`Insufficient blood stock at this facility. Available: ${stock ? stock.units : 0} units.`);
    }

    // 3. Deduct stock
    const { error: deductErr } = await supabase
      .from('blood_stock')
      .update({ units: stock.units - unitsToDispatch, last_updated: new Date().toISOString() })
      .eq('id', stock.id);
    if (deductErr) throw deductErr;

    // 4. Update request status
    const newFulfilled = req.units_fulfilled + parseInt(unitsToDispatch);
    const newStatus = newFulfilled >= req.units_needed ? 'fulfilled' : 'pending';

    const { data: updatedReq, error: updateErr } = await supabase
      .from('blood_requests')
      .update({ units_fulfilled: newFulfilled, status: newStatus })
      .eq('id', requestId)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return updatedReq;
  } else {
    const requests = getLocal('rp_requests');
    const stocks = getLocal('rp_stock');

    const reqIdx = requests.findIndex(r => r.id === requestId);
    if (reqIdx === -1) throw new Error('Request not found.');
    const req = requests[reqIdx];

    const stockIdx = stocks.findIndex(s => s.hospital_id === hospitalId && s.blood_type === req.blood_type);
    const stock = stockIdx > -1 ? stocks[stockIdx] : null;

    if (!stock || stock.units < unitsToDispatch) {
      throw new Error(`Insufficient blood stock. Available: ${stock ? stock.units : 0} units.`);
    }

    // Deduct stock
    stocks[stockIdx].units -= parseInt(unitsToDispatch);
    stocks[stockIdx].last_updated = new Date().toISOString();

    // Increment fulfillment
    req.units_fulfilled += parseInt(unitsToDispatch);
    if (req.units_fulfilled >= req.units_needed) {
      req.status = 'fulfilled';
    }

    setLocal('rp_requests', requests);
    setLocal('rp_stock', stocks);
    return req;
  }
}

/* ==========================================================
   DONATIONS API
   ========================================================== */

export async function getDonations(userId) {
  if (supabase) {
    let query = supabase.from('donations').select(`
      id,
      donor_id,
      hospital_id,
      blood_type,
      units,
      donation_date,
      status,
      created_at,
      hospitals (name)
    `);
    
    if (userId) {
      query = query.eq('donor_id', userId);
    }

    const { data, error } = await query.order('donation_date', { ascending: false });
    if (error) throw error;

    return data.map(item => ({
      ...item,
      hospital_name: item.hospitals ? item.hospitals.name : 'Unknown Hospital'
    }));
  } else {
    const donations = getLocal('rp_donations');
    const hospitals = getLocal('rp_hospitals');

    const filtered = userId ? donations.filter(d => d.donor_id === userId) : donations;

    return filtered.map(d => {
      const h = hospitals.find(hospital => hospital.id === d.hospital_id);
      return {
        ...d,
        hospital_name: h ? h.name : 'Unknown Center'
      };
    }).sort((a, b) => new Date(b.donation_date) - new Date(a.donation_date));
  }
}

export async function scheduleDonation(donationData) {
  const currentUser = getCurrentUser();
  if (!currentUser) throw new Error('Must be logged in to schedule donations');

  const { hospital_id, date, units } = donationData;

  if (supabase) {
    const { data, error } = await supabase
      .from('donations')
      .insert({
        donor_id: currentUser.id,
        hospital_id,
        blood_type: currentUser.blood_type,
        units: parseInt(units),
        donation_date: date,
        status: 'scheduled'
      })
      .select();
    if (error) throw error;
    return data[0];
  } else {
    const donations = getLocal('rp_donations');
    const newDonation = {
      id: 'don-' + Math.random().toString(36).substr(2, 9),
      donor_id: currentUser.id,
      hospital_id,
      blood_type: currentUser.blood_type,
      units: parseInt(units),
      donation_date: date,
      status: 'scheduled',
      created_at: new Date().toISOString()
    };

    donations.push(newDonation);
    setLocal('rp_donations', donations);
    return newDonation;
  }
}

export async function updateDonationStatus(donationId, newStatus) {
  if (supabase) {
    const { data, error } = await supabase
      .from('donations')
      .update({ status: newStatus })
      .eq('id', donationId)
      .select()
      .single();
    if (error) throw error;
    return data;
  } else {
    const donations = getLocal('rp_donations');
    const donIdx = donations.findIndex(d => d.id === donationId);
    if (donIdx === -1) throw new Error('Donation records not found.');

    donations[donIdx].status = newStatus;

    // If marked completed, trigger stock addition automatically
    if (newStatus === 'completed') {
      const stocks = getLocal('rp_stock');
      const d = donations[donIdx];
      const stockIdx = stocks.findIndex(s => s.hospital_id === d.hospital_id && s.blood_type === d.blood_type);

      if (stockIdx > -1) {
        stocks[stockIdx].units += d.units;
        stocks[stockIdx].last_updated = new Date().toISOString();
      } else {
        stocks.push({
          id: 's-' + Math.random().toString(36).substr(2, 9),
          hospital_id: d.hospital_id,
          blood_type: d.blood_type,
          units: d.units,
          last_updated: new Date().toISOString()
        });
      }
      setLocal('rp_stock', stocks);
    }

    setLocal('rp_donations', donations);
    return donations[donIdx];
  }
}
