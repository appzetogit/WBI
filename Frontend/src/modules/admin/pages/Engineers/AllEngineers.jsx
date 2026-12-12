import PeopleList from '../../components/people/PeopleList';
import adminEngineerService from '../../../../services/adminEngineerService';
import { formatEngineerServiceLabel } from '../../utils/adminHelpers';

const api = {
  list: adminEngineerService.getAllEngineers,
  approve: adminEngineerService.approveEngineer,
  reject: adminEngineerService.rejectEngineer,
  toggle: adminEngineerService.toggleStatus,
  remove: adminEngineerService.deleteEngineer
};

const toRow = (engineer) => ({
  id: engineer._id,
  name: engineer.name,
  email: engineer.email,
  phone: engineer.phone,
  serviceCategory: formatEngineerServiceLabel(engineer),
  approvalStatus: engineer.approvalStatus,
  isActive: engineer.isActive,
  engineerType: engineer.engineerType || 'freelancer',
  online: ['ONLINE', 'BUSY'].includes(String(engineer.status || '').toUpperCase())
});

const filters = [
  { key: 'type', options: [['all', 'All types'], ['vendor_engineer', 'Vendor engineers'], ['freelancer', 'Freelancers']], match: (e, v) => e.engineerType === v },
  { key: 'availability', options: [['all', 'Online + offline'], ['online', 'Online'], ['offline', 'Offline']], match: (e, v) => e.online === (v === 'online') }
];

const AllEngineers = () => <PeopleList noun="engineer" path="/admin/engineers" api={api} toRow={toRow} filters={filters} />;

export default AllEngineers;
