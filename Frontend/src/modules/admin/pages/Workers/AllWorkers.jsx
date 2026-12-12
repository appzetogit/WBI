import PeopleList from '../../components/people/PeopleList';
import adminWorkerService from '../../../../services/adminWorkerService';

const api = {
  list: adminWorkerService.getAllWorkers,
  approve: adminWorkerService.approveWorker,
  reject: adminWorkerService.rejectWorker,
  toggle: adminWorkerService.toggleStatus,
  remove: adminWorkerService.deleteWorker
};

const toRow = (worker) => ({
  id: worker._id,
  name: worker.name,
  email: worker.email,
  phone: worker.phone,
  serviceCategory: worker.serviceCategory || worker.service || '',
  approvalStatus: worker.approvalStatus,
  isActive: worker.isActive
});

const AllWorkers = () => <PeopleList noun="worker" path="/admin/workers" api={api} toRow={toRow} />;

export default AllWorkers;
