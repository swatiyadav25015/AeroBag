document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initSidebar();
  initEstimator();
  initAuth();

  const page = document.body.dataset.page;
  if (page === 'customer') {
    initCustomerDashboard();
  } else if (page === 'admin') {
    initAdminDashboard();
  }
});

function initTheme() {
  const saved = localStorage.getItem('aerobag-theme');
  if (saved === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  const btn = document.getElementById('themeToggleBtn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('aerobag-theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('aerobag-theme', 'dark');
    }
  });
}

function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const collapseBtn = document.getElementById('collapseSidebarBtn');
  const mobileBtn = document.getElementById('mobileMenuBtn');

  if (collapseBtn && sidebar) {
    collapseBtn.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
    });
  }
  if (mobileBtn && sidebar) {
    mobileBtn.addEventListener('click', () => {
      sidebar.classList.toggle('mobile-open');
    });
  }
}

function showAlert(el, message, type = 'error') {
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert-${type}`;
  el.style.display = 'block';
  setTimeout(() => {
    el.style.display = 'none';
  }, 4500);
}

async function fetchFare(bags, weight) {
  try {
    const res = await fetch('/api/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bags: Number(bags) || 1, weight: Number(weight) || 1 })
    });
    const data = await res.json();
    if (res.ok && data.fare !== undefined) {
      return Number(data.fare);
    }
  } catch (err) {}
  return 15 + (Number(bags) || 1) * 5 + (Number(weight) || 1) * 0.5;
}

function initEstimator() {
  const form = document.getElementById('estimatorForm');
  if (!form) return;

  const bagsInput = document.getElementById('estBags');
  const weightInput = document.getElementById('estWeight');
  const output = document.getElementById('estFareResult');

  const updateEstimate = async () => {
    const fare = await fetchFare(bagsInput.value, weightInput.value);
    output.textContent = `$${fare.toFixed(2)}`;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await updateEstimate();
  });

  bagsInput.addEventListener('input', updateEstimate);
  weightInput.addEventListener('input', updateEstimate);
}

function initAuth() {
  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const alertBox = document.getElementById('authAlert');

  if (!loginForm || !registerForm) return;

  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    loginForm.style.display = 'block';
    registerForm.style.display = 'none';
  });

  tabRegister.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    registerForm.style.display = 'block';
    loginForm.style.display = 'none';
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) {
        showAlert(alertBox, data.error || 'Login failed', 'error');
        return;
      }
      window.location.href = data.redirect || '/dashboard';
    } catch (err) {
      showAlert(alertBox, 'Unable to reach server', 'error');
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const password = document.getElementById('regPassword').value;

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password })
      });
      const data = await res.json();
      if (!res.ok) {
        showAlert(alertBox, data.error || 'Registration failed', 'error');
        return;
      }
      showAlert(alertBox, 'Account created! Redirecting...', 'success');
      setTimeout(() => {
        window.location.href = data.redirect || '/dashboard';
      }, 800);
    } catch (err) {
      showAlert(alertBox, 'Unable to reach server', 'error');
    }
  });
}

function getStatusClass(status) {
  const s = (status || '').toLowerCase();
  if (s === 'pending') return 'status-pending';
  if (s === 'assigned') return 'status-assigned';
  if (s === 'picked up') return 'status-picked';
  if (s === 'out for delivery') return 'status-transit';
  if (s === 'delivered') return 'status-delivered';
  if (s === 'cancelled') return 'status-cancelled';
  return 'status-pending';
}

function matchesFilter(status, filter) {
  if (filter === 'All') return true;
  if (filter === 'In Transit') {
    return ['Assigned', 'Picked Up', 'Out for Delivery'].includes(status);
  }
  return status === filter;
}

function initCustomerDashboard() {
  let allBookings = [];
  let activeFilter = 'All';

  const drawer = document.getElementById('bookingDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  const openBtn = document.getElementById('openDrawerBtn');
  const sidebarNewBtn = document.getElementById('sidebarNewBooking');
  const closeBtn = document.getElementById('closeDrawerBtn');
  const bookingForm = document.getElementById('newBookingForm');
  const bookingAlert = document.getElementById('bookingAlert');
  const searchInput = document.getElementById('customerSearch');
  const bagsInput = document.getElementById('bookBags');
  const weightInput = document.getElementById('bookWeight');
  const liveFareEl = document.getElementById('bookLiveFare');

  const openDrawer = () => {
    drawer.classList.add('open');
    backdrop.classList.add('open');
  };

  const closeDrawer = () => {
    drawer.classList.remove('open');
    backdrop.classList.remove('open');
  };

  if (openBtn) openBtn.addEventListener('click', openDrawer);
  if (sidebarNewBtn) sidebarNewBtn.addEventListener('click', openDrawer);
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (backdrop) backdrop.addEventListener('click', closeDrawer);

  const updateDrawerFare = async () => {
    const fare = await fetchFare(bagsInput.value, weightInput.value);
    liveFareEl.textContent = `$${fare.toFixed(2)}`;
  };

  bagsInput.addEventListener('input', updateDrawerFare);
  weightInput.addEventListener('input', updateDrawerFare);

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      airport: document.getElementById('bookAirport').value,
      terminal: document.getElementById('bookTerminal').value.trim(),
      address: document.getElementById('bookAddress').value.trim(),
      pickup_time: document.getElementById('bookTime').value,
      bags: Number(bagsInput.value),
      weight: Number(weightInput.value)
    };

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        showAlert(bookingAlert, data.error || 'Could not create booking', 'error');
        return;
      }
      bookingForm.reset();
      updateDrawerFare();
      closeDrawer();
      await loadBookings();
    } catch (err) {
      showAlert(bookingAlert, 'Server error while creating booking', 'error');
    }
  });

  const setFilter = (filter) => {
    activeFilter = filter;
    document.querySelectorAll('#customerFilterPills .pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.filter === filter);
    });
    document.querySelectorAll('.sidebar-link[data-filter]').forEach((l) => {
      l.classList.toggle('active', l.dataset.filter === filter);
    });
    renderTable();
  };

  document.querySelectorAll('#customerFilterPills .pill, .sidebar-link[data-filter]').forEach((el) => {
    el.addEventListener('click', () => setFilter(el.dataset.filter));
  });

  document.querySelectorAll('.stat-card[data-stat-filter]').forEach((card) => {
    card.addEventListener('click', () => setFilter(card.dataset.statFilter));
  });

  if (searchInput) {
    searchInput.addEventListener('input', renderTable);
  }

  function updateTracker(booking) {
    const subtitle = document.getElementById('trackerSubtitle');
    const otpEl = document.getElementById('trackerOtp');
    const progressEl = document.getElementById('trackerProgress');
    const agentEl = document.getElementById('trackerAgentInfo');
    const nodes = document.querySelectorAll('#trackerSteps .tracker-node');

    if (!booking) {
      subtitle.textContent = 'No active booking selected';
      otpEl.textContent = 'Handover OTP: ----';
      progressEl.style.width = '0%';
      agentEl.textContent = '';
      nodes.forEach((n) => n.classList.remove('completed', 'active'));
      return;
    }

    const stages = ['Pending', 'Assigned', 'Picked Up', 'Out for Delivery', 'Delivered'];
    const idx = Math.max(0, stages.indexOf(booking.status));

    subtitle.textContent = `${booking.booking_id} • ${booking.airport} → ${booking.address}`;
    otpEl.textContent = `Handover OTP: ${booking.otp || '----'}`;
    progressEl.style.width = `${(idx / 4) * 88}%`;
    agentEl.textContent = booking.agent
      ? `Assigned Delivery Agent: ${booking.agent}`
      : 'Delivery agent will be assigned shortly.';

    nodes.forEach((node, i) => {
      node.classList.remove('completed', 'active');
      if (i < idx) node.classList.add('completed');
      else if (i === idx) node.classList.add('active');
    });
  }

  function renderStats() {
    const active = allBookings.filter((b) =>
      ['Pending', 'Assigned', 'Picked Up', 'Out for Delivery'].includes(b.status)
    );
    const completed = allBookings.filter((b) => b.status === 'Delivered');
    const nextPending = allBookings.find((b) => b.status === 'Pending');

    document.getElementById('statActive').textContent = active.length;
    document.getElementById('statCompleted').textContent = completed.length;
    document.getElementById('statNextPickup').textContent = nextPending
      ? (nextPending.pickup_time || '').replace('T', ' ')
      : 'None';
    document.getElementById('statNextId').textContent = nextPending
      ? `${nextPending.booking_id} • ${nextPending.airport}`
      : 'No upcoming pickup';
  }

  function renderTable() {
    const tbody = document.getElementById('customerBookingsBody');
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();

    const filtered = allBookings.filter((b) => {
      const matchStatus = matchesFilter(b.status, activeFilter);
      const text = `${b.booking_id} ${b.airport} ${b.terminal} ${b.address}`.toLowerCase();
      return matchStatus && text.includes(query);
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:28px;">No bookings found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (b) => `
      <tr>
        <td><strong>${b.booking_id}</strong></td>
        <td>${b.airport}<br><small style="color:var(--text-muted);">${b.terminal || ''}</small></td>
        <td>${b.address}</td>
        <td>${b.bags} bag(s) / ${b.weight} kg</td>
        <td><strong>$${Number(b.fare || 0).toFixed(2)}</strong></td>
        <td><span class="status-badge ${getStatusClass(b.status)}">${b.status}</span></td>
        <td><button type="button" class="btn btn-outline btn-sm track-btn" data-id="${b.booking_id}">Track</button></td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.track-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const selected = allBookings.find((item) => item.booking_id === btn.dataset.id);
        updateTracker(selected);
        document.getElementById('trackerPanel').scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  async function loadBookings() {
    try {
      const res = await fetch('/api/customer/bookings');
      const data = await res.json();
      allBookings = Array.isArray(data) ? data : data.bookings || [];
      renderStats();
      renderTable();
      updateTracker(allBookings[0] || null);
    } catch (err) {
      document.getElementById('customerBookingsBody').innerHTML =
        '<tr><td colspan="7" style="text-align:center;color:var(--cancelled-text);padding:28px;">Failed to load bookings.</td></tr>';
    }
  }

  loadBookings();
}

function initAdminDashboard() {
  let allBookings = [];
  let activeFilter = 'All';

  const searchInput = document.getElementById('adminSearch');
  const refreshBtn = document.getElementById('refreshAdminBtn');
  const alertBox = document.getElementById('adminAlert');

  const setFilter = (filter) => {
    activeFilter = filter;
    document.querySelectorAll('#adminFilterPills .pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.filter === filter);
    });
    document.querySelectorAll('.sidebar-link[data-filter]').forEach((l) => {
      l.classList.toggle('active', l.dataset.filter === filter);
    });
    renderTable();
  };

  document.querySelectorAll('#adminFilterPills .pill, .sidebar-link[data-filter]').forEach((el) => {
    el.addEventListener('click', () => setFilter(el.dataset.filter));
  });

  document.querySelectorAll('.stat-card[data-stat-filter]').forEach((card) => {
    card.addEventListener('click', () => setFilter(card.dataset.statFilter));
  });

  if (searchInput) searchInput.addEventListener('input', renderTable);
  if (refreshBtn) refreshBtn.addEventListener('click', loadAdminBookings);

  function renderStats() {
    const total = allBookings.length;
    const pending = allBookings.filter((b) => b.status === 'Pending').length;
    const transit = allBookings.filter((b) =>
      ['Assigned', 'Picked Up', 'Out for Delivery'].includes(b.status)
    ).length;
    const revenue = allBookings
      .filter((b) => b.status !== 'Cancelled')
      .reduce((sum, b) => sum + Number(b.fare || 0), 0);

    document.getElementById('adminStatTotal').textContent = total;
    document.getElementById('adminStatPending').textContent = pending;
    document.getElementById('adminStatTransit').textContent = transit;
    document.getElementById('adminStatRevenue').textContent = `$${revenue.toFixed(2)}`;
  }

  function renderTable() {
    const tbody = document.getElementById('adminBookingsBody');
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();

    const filtered = allBookings.filter((b) => {
      const matchStatus = matchesFilter(b.status, activeFilter);
      const text = `${b.booking_id} ${b.customer_name || ''} ${b.customer_email || ''} ${b.agent || ''} ${b.airport}`.toLowerCase();
      return matchStatus && text.includes(query);
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:28px;">No orders found.</td></tr>';
      return;
    }

    const statuses = ['Pending', 'Assigned', 'Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled'];

    tbody.innerHTML = filtered
      .map(
        (b) => `
      <tr>
        <td><strong>${b.booking_id}</strong><br><small style="color:var(--text-muted);">OTP: ${b.otp || '----'}</small></td>
        <td>${b.customer_name || 'Customer'}<br><small style="color:var(--text-muted);">${b.customer_email || ''}</small></td>
        <td>${b.airport}<br><small style="color:var(--text-muted);">${b.address}</small></td>
        <td>
          <input type="text" class="form-control agent-input" data-id="${b.booking_id}" value="${b.agent || ''}" placeholder="Assign agent" style="padding:7px 10px;min-width:140px;">
        </td>
        <td>
          <select class="form-control status-select" data-id="${b.booking_id}" style="padding:7px 10px;min-width:150px;">
            ${statuses.map((st) => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </td>
        <td>
          <button type="button" class="btn btn-primary btn-sm save-order-btn" data-id="${b.booking_id}">Update</button>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.save-order-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const agent = tbody.querySelector(`.agent-input[data-id="${id}"]`).value.trim();
        const status = tbody.querySelector(`.status-select[data-id="${id}"]`).value;

        try {
          const res = await fetch(`/api/admin/bookings/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agent, status })
          });
          const data = await res.json();
          if (!res.ok) {
            showAlert(alertBox, data.error || 'Update failed', 'error');
            return;
          }
          showAlert(alertBox, `Order ${id} updated to ${status}`, 'success');
          await loadAdminBookings();
        } catch (err) {
          showAlert(alertBox, 'Server error while updating order', 'error');
        }
      });
    });
  }

  async function loadAdminBookings() {
    try {
      const res = await fetch('/api/admin/bookings');
      const data = await res.json();
      allBookings = Array.isArray(data) ? data : data.bookings || [];
      renderStats();
      renderTable();
    } catch (err) {
      document.getElementById('adminBookingsBody').innerHTML =
        '<tr><td colspan="6" style="text-align:center;color:var(--cancelled-text);padding:28px;">Failed to load orders.</td></tr>';
    }
  }

  loadAdminBookings();
}