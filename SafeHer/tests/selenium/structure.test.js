import { expect } from 'chai';
import { By } from 'selenium-webdriver';
import { buildDriver } from '../helpers/driver.js';
import { BASE_URL } from '../helpers/config.js';
import { api } from '../helpers/http.js';
import { button, click, nav, see, signIn } from './web.js';

// React mounts only the current screen. Visit it before checking its controls.
// The app's full map, movement and emergency flows run in web-journey.cjs.
describe('Selenium :: Web screens', function () {
  this.timeout(30000);
  let driver;
  const open = target => click(driver,target);
  const visible = async (...targets) => {
    for (const target of targets) await see(driver,target);
  };
  const heading = name => By.xpath("//*[self::h1 or self::h2 or self::h3][normalize-space(.)='"+name+"']");
  before(async () => {
    if (!['127.0.0.1','localhost'].includes(new URL(BASE_URL).hostname)) throw Error('Use a local fixture server');
    driver = await buildDriver();
  });
  after(async () => { if (driver) await driver.quit(); });
  it('serves the branded welcome page with a keyboard-accessible privacy dialog', async () => {
    await driver.get(BASE_URL);
    await visible('html','main#web-main','.intro-copy h1','.intro-scene','.intro-actions .primary-action','.intro-panel footer');
    expect(await driver.getTitle()).to.contain('SafeHer Route');
    await open('.intro-actions p button');
    await visible('dialog[open] #privacy-heading');
  });
  describe('Signed-in user', () => {
    before(async () => {
      const person = {full_name:'Web Test',email:'qa'+Date.now()+'@example.invalid',password:'Sample1!',
        phone:'+12025550121',date_of_birth:'1998-01-20',gender:'prefer_not_to_say'};
      expect((await api.post('/auth/register',person)).status).to.equal(200);
      await signIn(driver,person);
    });
    it('shows route inputs and the device controls on the home map', async () => {
      await visible('section[aria-label="Plan a route"]','section[aria-label="Map"] .leaflet-container',
        'input[aria-label="Origin point"]','input[aria-label="Destination address or place"]',
        '[aria-label="Swap locations"]','[aria-label="Locate me"]',button('Find Routes'),
        button('My routes & places'),'section[aria-label="Nearby support"]');
      expect(await driver.findElements(By.name('travel-mode'))).to.have.length(3);
      expect(await driver.findElements(nav('Admin (Super)'))).to.have.length(0);
    });
    it('exposes the header, SOS button and all user navigation items', async () => {
      await visible('header [aria-label=Notifications]','header [aria-label="User Profile"]',
        ...['Home','Navigate','Nearby','Trusted Contacts','SOS','Profile','Settings'].map(nav));
      expect(await (await see(driver,'header [title="Emergency SOS"]')).getText()).to.include('SOS');
    });
    it('offers a way back from route comparison when no destination is set', async () => {
      await open(nav('Navigate'));
      await visible(heading('Route Options'),heading('Choose a destination'),button('Go to map'));
      await open(button('Go to map'));
      await visible(button('Find Routes'));
    });
    it('mounts Nearby search and the map together', async () => {
      await open(nav('Nearby'));
      await visible('input[aria-label="Search nearby facilities"]','.leaflet-container');
    });
    it('opens and cancels adding a contact without sending anything', async () => {
      await open(nav('Trusted Contacts'));
      await open('button[title="Add a trusted contact"]');
      await visible('#contact-name','#contact-number','#contact-relationship',button('Cancel'));
      await open(button('Cancel'));
    });
    it('offers emergency and practice controls without activating either', async () => {
      await open(nav('SOS'));
      await visible('[aria-label="Trigger Emergency SOS"]','#sos-action-hint','[aria-label="Journey options"]',button('Start practice'));
    });
    it('opens the profile editor and protects the account email', async () => {
      await open(nav('Profile'));
      await visible('[data-purpose=user-info-section]',button('Edit Profile'),button('My Routes'),
        button('Account security'),button('Privacy & Permissions'),button('Log Out'));
      await open(button('Edit Profile'));
      for (const name of ['name','email','phone','notes','home','work']) await visible('#EditProfileModal-'+name);
      expect(await (await see(driver,'#EditProfileModal-email')).getAttribute('readonly')).to.equal('true');
      await open(button('Cancel'));
    });
    it('provides all three themes, animation preferences and saved trips', async () => {
      await open(nav('Settings'));
      await visible('#settings-title','dialog[open] .motion-switch',button('Saved places, history & reminders'));
      expect(await driver.findElements(By.name('theme'))).to.have.length(3);
      await open(button('Saved places, history & reminders'));
      await visible(heading('History & reminders'),'button[aria-label="Close saved trips"]');
      await open('button[aria-label="Close saved trips"]');
    });
  });
  describe('Administrator', () => {
    before(async () => {
      await signIn(driver,{email:'admin@safeher.org',password:'Admin@123'});
      await open(nav('Admin (Super)'));
    });
    for (const [tab,title] of Object.entries({
      'User Management':'Registered Users','Announcements':'New announcement','Facilities':'Seed Facilities (fallback list)',
      'Activity Logs':'Activity & Telemetry','Audit Trail':'Admin Audit Trail'
    })) {
      it('loads '+tab, async () => { await open(button(tab)); await visible(heading(title)); });
    }
    it('reports local database mode honestly', async () => {
      await open(button('System Health'));
      await visible(By.xpath("//*[normalize-space(.)='In memory only']"));
    });
  });
});
