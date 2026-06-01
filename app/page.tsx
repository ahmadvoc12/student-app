'use client';

import {
  Box,
  Button,
  Input,
  useToast,
  Spinner,
  Flex,
  Text,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Checkbox,
  SimpleGrid,
  FormControl,
  FormLabel,
  Switch,
  Divider,
  Card,
  CardBody,
  CardHeader,
  HStack,
  VStack,
  IconButton,
  Badge,
  Tooltip,
  Tag,
  Select,
  FormHelperText,
  Alert,
  AlertIcon,
} from '@chakra-ui/react';

import {
  EditIcon,
  ViewIcon,
  DeleteIcon,
  AddIcon,
} from '@chakra-ui/icons';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useCallback } from 'react';
import { useSolidSession } from '@/contexts/SolidSessionContext';

import {
  getSolidDataset,
  saveSolidDatasetAt,
  setThing,
  createThing,
  buildThing,
  createSolidDataset,
  getPodUrlAll,
  getContainedResourceUrlAll,
  getThingAll,
  getStringNoLocale,
  getDatetime,
  setStringNoLocale,
  setDatetime,
  addUrl,
  getUrlAll,
  Thing,
  SolidDataset,
} from '@inrupt/solid-client';

import { RDF, DCTERMS, XSD } from '@inrupt/vocab-common-rdf';
import { v4 as uuidv4 } from 'uuid';

/* ======================================================
   CONSTANTS
====================================================== */
const HEALTH_FOLDER = 'public/student-data/';
const DPV = 'https://w3id.org/dpv#';
const SCHEMA = 'https://schema.org/';
const EX = 'https://example.org/student#';

/* ======================================================
   DPV FIELD DEFINITIONS (Schema.org + DPV Mapping)
====================================================== */
const DPV_FIELDS: Array<{
  key: string;
  label: string;
  predicate: string;
  dpvPersonalData: string;
  dpvCategory: string;
  dataType?: 'string' | 'date' | 'email';
  placeholder?: string;
}> = [
  {
    key: 'identifier',
    label: 'Identifier Number Person',
    predicate: `${SCHEMA}identifier`,
    dpvPersonalData: `${DPV}IdentifyingPersonalData`,
    dpvCategory: `${DPV}SensitivePersonalData`,
    dataType: 'string',
    placeholder: 'e.g., STU-2024-001'
  },
  {
    key: 'name',
    label: 'Name',
    predicate: `${SCHEMA}name`,
    dpvPersonalData: `${DPV}PersonalData`,
    dpvCategory: `${DPV}IdentifyingPersonalData`,
    dataType: 'string',
    placeholder: 'Full name'
  },
  {
    key: 'email',
    label: 'Email',
    predicate: `${SCHEMA}email`,
    dpvPersonalData: `${DPV}ContactPersonalData`,
    dpvCategory: `${DPV}PersonalData`,
    dataType: 'email',
    placeholder: 'student@example.com'
  },
  {
    key: 'birthDate',
    label: 'Birth Date',
    predicate: `${SCHEMA}birthDate`,
    dpvPersonalData: `${DPV}DemographicPersonalData`,
    dpvCategory: `${DPV}SpecialCategoryPersonalData`,
    dataType: 'date',
    placeholder: 'YYYY-MM-DD'
  },
  {
    key: 'birthPlace',
    label: 'Birth Place',
    predicate: `${SCHEMA}birthPlace`,
    dpvPersonalData: `${DPV}LocationPersonalData`,
    dpvCategory: `${DPV}PersonalData`,
    dataType: 'string',
    placeholder: 'City, Country'
  },
  {
    key: 'parent',
    label: 'Parent',
    predicate: `${SCHEMA}parent`,
    dpvPersonalData: `${DPV}PersonalData`,
    dpvCategory: `${DPV}FamilyPersonalData`,
    dataType: 'string',
    placeholder: "Parent's name"
  }
];

type UserConsent = Record<string, boolean>;

type StudentRecord = {
  id: string;
  createdAt: string;
  updatedAt?: string;
  [key: string]: string | undefined;
};

/* ======================================================
   UTILS
====================================================== */
function formatDateForInput(dateString: string | null): string {
  if (!dateString) return '';
  // Convert ISO string to YYYY-MM-DD for input type="date"
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return date.toISOString().split('T')[0];
}

function formatDateForStorage(value: string): string {
  // If already ISO format, return as-is
  if (value.includes('T')) return value;
  // Convert YYYY-MM-DD to ISO
  const date = new Date(value);
  if (!isNaN(date.getTime())) return date.toISOString();
  return value;
}

/* ======================================================
   PAGE COMPONENT
====================================================== */
export default function StudentDataPage() {
  const { session, isLoggedIn } = useSolidSession();
  const router = useRouter();
  const toast = useToast();

  // Data states
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Form states
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [selectedRecord, setSelectedRecord] = useState<StudentRecord | null>(null);
  
  // Consent states
  const [consent, setConsent] = useState<UserConsent | null>(null);
  const [draftConsent, setDraftConsent] = useState<UserConsent>({});
  
  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // UI flags
  const [violationMode, setViolationMode] = useState(false);

  /* =========================
     AUTH CHECK
  ========================= */
  useEffect(() => {
    if (!isLoggedIn) router.replace('/sign-in');
  }, [isLoggedIn, router]);

  /* =========================
     LOAD SAVED CONSENT
  ========================= */
  useEffect(() => {
    const saved = localStorage.getItem('student-consent');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setConsent(parsed);
        setDraftConsent(parsed);
      } catch (e) {
        console.error('Failed to parse consent:', e);
      }
    }
  }, []);

  /* =========================
     SHOW CONSENT IF NEEDED
  ========================= */
  useEffect(() => {
    if (session?.info?.webId && consent === null) {
      setShowConsent(true);
    }
  }, [session, consent]);

  /* =========================
     INIT POD & LOAD RECORDS
  ========================= */
  useEffect(() => {
    if (!session?.info?.webId || !consent || showConsent) return;

    (async () => {
      try {
        const podUrls = await getPodUrlAll(session.info.webId!, {
          fetch: session.fetch
        });
        const storage = podUrls[0];
        await ensureFolder(storage + HEALTH_FOLDER);
        await loadStudentRecords(storage + HEALTH_FOLDER);
      } catch (e) {
        console.error('Failed to init pod:', e);
        toast({
          title: 'Failed to load data',
          description: 'Please check your connection',
          status: 'error',
          duration: 3000
        });
      }
    })();
  }, [session, consent, showConsent, violationMode]);

  /* =========================
     ENSURE FOLDER EXISTS
  ========================= */
  const ensureFolder = async (url: string) => {
    try {
      await getSolidDataset(url, { fetch: session.fetch });
    } catch (err: any) {
      if (err?.status === 404) {
        // Create folder using LDP BasicContainer
        await session.fetch(url, {
          method: 'PUT',
          headers: {
            'Content-Type': 'text/turtle',
            'Link': '<http://www.w3.org/ns/ldp#BasicContainer>; rel="type"'
          },
          body: '@prefix ldp: <http://www.w3.org/ns/ldp#> .\n'
        });
      } else {
        throw err;
      }
    }
  };

  /* =========================
     LOAD STUDENT RECORDS
  ========================= */
  const loadStudentRecords = async (folderUrl: string) => {
    setLoading(true);
    try {
      const container = await getSolidDataset(folderUrl, { fetch: session.fetch });
      const files = getContainedResourceUrlAll(container);
      const loaded: StudentRecord[] = [];

      for (const file of files) {
        if (!file.endsWith('.ttl')) continue;
        
        try {
          const ds = await getSolidDataset(file, { fetch: session.fetch });
          const thing = getThingAll(ds).find(t => 
            getUrlAll(t, RDF.type).includes(`${SCHEMA}Person`)
          );
          if (!thing) continue;

          const record: StudentRecord = {
            id: file,
            createdAt: getStringNoLocale(thing, DCTERMS.created) ?? new Date().toISOString(),
            updatedAt: getStringNoLocale(thing, DCTERMS.modified) ?? undefined
          };

          // Load field values based on consent OR violation mode
          DPV_FIELDS.forEach(field => {
            if (violationMode || consent?.[field.key]) {
              const value = getStringNoLocale(thing, field.predicate);
              if (value) record[field.key] = value;
            }
          });

          loaded.push(record);
        } catch (e) {
          console.warn(`Failed to load ${file}:`, e);
        }
      }

      // Sort by createdAt descending
      setRecords(loaded.sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ));
    } catch (e) {
      console.error('Failed to load records:', e);
      toast({
        title: 'Load failed',
        status: 'error',
        duration: 3000
      });
    } finally {
      setLoading(false);
    }
  };

  /* =========================
     SAVE RECORD (Create/Update)
  ========================= */
  const saveStudentRecord = async () => {
    // Validate required fields
    if (!formData.identifier?.trim()) {
      toast({
        title: 'Identifier required',
        description: 'Please enter an identifier',
        status: 'warning',
        duration: 3000
      });
      return;
    }

    setLoading(true);
    try {
      const podUrls = await getPodUrlAll(session.info.webId!, {
        fetch: session.fetch
      });
      const baseUrl = podUrls[0];
      
      // Use existing ID for update, or generate new for create
      const fileUrl = selectedRecord?.id ?? `${baseUrl}${HEALTH_FOLDER}student-${uuidv4()}.ttl`;

      let dataset = createSolidDataset();

      // Build the Thing with DPV compliance
      let builder = buildThing(createThing({ name: 'student' }))
        .addUrl(RDF.type, `${SCHEMA}Person`)
        .addStringNoLocale(DCTERMS.created, 
          selectedRecord?.createdAt ?? new Date().toISOString()
        )
        .addStringNoLocale(DCTERMS.modified, new Date().toISOString())
        .addUrl(`${DPV}hasLegalBasis`, `${DPV}ExplicitConsent`)
        .addUrl(`${DPV}hasProcessing`, `${DPV}Collection`);

      // Add field values based on consent
      DPV_FIELDS.forEach(field => {
        // Only save if user has consented OR in violation mode (for testing)
        if ((consent?.[field.key] || violationMode) && formData[field.key]?.trim()) {
          const value = field.dataType === 'date' 
            ? formatDateForStorage(formData[field.key])
            : formData[field.key];
            
          builder = builder
            .addStringNoLocale(field.predicate, value)
            .addUrl(`${DPV}hasPersonalData`, field.dpvPersonalData)
            .addUrl(`${DPV}hasDataCategory`, field.dpvCategory);
        }
      });

      dataset = setThing(dataset, builder.build());
      await saveSolidDatasetAt(fileUrl, dataset, { fetch: session.fetch });

      // Reset and reload
      setShowAddModal(false);
      setShowDetailModal(false);
      setFormData({});
      setSelectedRecord(null);
      setIsEditing(false);
      
      await loadStudentRecords(`${baseUrl}${HEALTH_FOLDER}`);

      toast({ 
        title: selectedRecord ? 'Record updated' : 'Record saved', 
        description: 'Data has been saved with your consent preferences',
        status: 'success',
        duration: 3000 
      });
    } catch (e: any) {
      console.error('Save failed:', e);
      toast({ 
        title: 'Save failed', 
        description: e?.message || 'Please try again',
        status: 'error',
        duration: 5000 
      });
    } finally {
      setLoading(false);
    }
  };

  /* =========================
     HANDLE CARD CLICK -> OPEN DETAIL
  ========================= */
  const handleViewRecord = (record: StudentRecord) => {
    setSelectedRecord(record);
    // Pre-fill form with existing data for potential editing
    const initialData: Record<string, string> = {};
    DPV_FIELDS.forEach(f => {
      if (record[f.key]) {
        initialData[f.key] = f.dataType === 'date' 
          ? formatDateForInput(record[f.key] as string)
          : record[f.key] as string;
      }
    });
    setFormData(initialData);
    setIsEditing(false);
    setShowDetailModal(true);
  };

  /* =========================
     HANDLE EDIT FROM DETAIL
  ========================= */
  const handleEditFromDetail = () => {
    setIsEditing(true);
  };

  /* =========================
     HANDLE DELETE RECORD - ✅ FIXED
  ========================= */
  const handleDeleteRecord = async (recordId: string) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    
    try {
      await session.fetch(recordId, {
        method: 'DELETE',
        headers: { 'Authorization': session.fetch.toString().includes('DPoP') ? 'DPoP' : '' }
      });
      
      // ✅ FIX: Store podUrls in variable first, then access [0]
      const podUrls = await getPodUrlAll(session.info.webId!, { fetch: session.fetch });
      const baseUrl = podUrls[0];
      await loadStudentRecords(`${baseUrl}${HEALTH_FOLDER}`);
      
      toast({ title: 'Record deleted', status: 'success', duration: 3000 });
      setShowDetailModal(false);
    } catch (e) {
      console.error('Delete failed:', e);
      toast({ title: 'Delete failed', status: 'error', duration: 3000 });
    }
  };

  /* =========================
     CONSENT HANDLERS
  ========================= */
  const handleConsentSave = () => {
    setConsent(draftConsent);
    localStorage.setItem('student-consent', JSON.stringify(draftConsent));
    setShowConsent(false);
    toast({ title: 'Consent saved', status: 'success', duration: 2000 });
  };

  /* =========================
     FORM INPUT HANDLER
  ========================= */
  const handleInputChange = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  /* =========================
     RENDER INPUT FIELD
  ========================= */
  const renderInputField = (field: typeof DPV_FIELDS[0], isEditable: boolean) => {
    const hasConsent = consent?.[field.key] || violationMode;
    
    if (!hasConsent && !isEditable) {
      return (
        <Alert key={field.key} status="warning" size="sm" mb={2}>
          <AlertIcon />
          <Text fontSize="sm">Consent required to view {field.label}</Text>
        </Alert>
      );
    }

    return (
      <FormControl key={field.key} mb={3} isRequired={field.key === 'identifier'}>
        <FormLabel fontSize="sm" fontWeight="medium">{field.label}</FormLabel>
        {isEditable ? (
          field.dataType === 'date' ? (
            <Input
              type="date"
              value={formData[field.key] ?? ''}
              onChange={(e) => handleInputChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              size="sm"
            />
          ) : field.dataType === 'email' ? (
            <Input
              type="email"
              value={formData[field.key] ?? ''}
              onChange={(e) => handleInputChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              size="sm"
            />
          ) : (
            <Input
              value={formData[field.key] ?? ''}
              onChange={(e) => handleInputChange(field.key, e.target.value)}
              placeholder={field.placeholder}
              size="sm"
            />
          )
        ) : (
          <Text fontSize="sm" p={2} bg="gray.50" borderRadius="md" minH="32px">
            {formData[field.key] || '-'}
          </Text>
        )}
        <FormHelperText fontSize="xs" color="gray.500">
          {field.dpvCategory.split('#')[1] || field.dpvCategory}
        </FormHelperText>
      </FormControl>
    );
  };

  /* ======================================================
     UI RENDER
  ====================================================== */
  return (
    <Box maxW="6xl" mx="auto" py={10} px={4}>
      {/* HEADER */}
      <Flex justify="space-between" align="center" mb={6} wrap="wrap" gap={3}>
        <VStack align="start" spacing={1}>
          <Text fontSize="2xl" fontWeight="bold">Student Data Management</Text>
          <Text fontSize="sm" color="gray.600">
            DPV-compliant personal data with consent management
          </Text>
        </VStack>
        <HStack wrap="wrap">
          <Badge colorScheme="purple">DPV · Schema.org</Badge>
          <Button 
            size="sm" 
            colorScheme="teal" 
            leftIcon={<AddIcon />} 
            onClick={() => {
              setSelectedRecord(null);
              setFormData({});
              setIsEditing(false);
              setShowAddModal(true);
            }}
          >
            Add Data
          </Button>
        </HStack>
      </Flex>

      <Divider mb={6} />

      {/* CONSENT SUMMARY */}
      {consent && (
        <Box mb={4} p={3} bg="blue.50" borderRadius="md" border="1px solid" borderColor="blue.200">
          <Text fontSize="sm" fontWeight="medium" mb={2}>Active Consent:</Text>
          <HStack spacing={2} wrap="wrap">
            {DPV_FIELDS.filter(f => consent[f.key]).map(f => (
              <Tag key={f.key} size="sm" colorScheme="green" variant="subtle">
                {f.label}
              </Tag>
            ))}
            {Object.values(consent).every(v => !v) && (
              <Text fontSize="xs" color="gray.600">No fields consented</Text>
            )}
          </HStack>
        </Box>
      )}

      {/* RECORDS GRID */}
      {loading ? (
        <Flex justify="center" py={10}>
          <Spinner size="lg" />
        </Flex>
      ) : records.length === 0 ? (
        <Alert status="info">
          <AlertIcon />
          <Text>No student records found. Click "Add Data" to create one.</Text>
        </Alert>
      ) : (
        <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={4}>
          {records.map((record) => (
            <Card 
              key={record.id} 
              cursor="pointer" 
              _hover={{ shadow: 'lg', transform: 'translateY(-2px)' }}
              transition="all 0.2s"
              onClick={() => handleViewRecord(record)}
              bg={selectedRecord?.id === record.id ? 'blue.50' : 'white'}
            >
              <CardHeader pb={2}>
                <Flex justify="space-between" align="start">
                  <VStack align="start" spacing={0}>
                    <Text fontWeight="bold" fontSize="md">
                      {record.name || record.identifier || 'Unnamed'}
                    </Text>
                    <Text fontSize="xs" color="gray.500">
                      ID: {record.identifier || 'N/A'}
                    </Text>
                  </VStack>
                  <Tooltip label="Click to view details">
                    <IconButton
                      aria-label="View"
                      icon={<ViewIcon />}
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleViewRecord(record);
                      }}
                    />
                  </Tooltip>
                </Flex>
              </CardHeader>
              <CardBody pt={0}>
                <VStack align="start" spacing={1}>
                  {record.email && (
                    <Text fontSize="xs">📧 {record.email}</Text>
                  )}
                  {record.birthDate && (
                    <Text fontSize="xs">🎂 {formatDateForInput(record.birthDate)}</Text>
                  )}
                  <Text fontSize="xs" color="gray.500">
                    Created: {new Date(record.createdAt).toLocaleDateString()}
                  </Text>
                </VStack>
              </CardBody>
            </Card>
          ))}
        </SimpleGrid>
      )}

      {/* ADD/EDIT MODAL */}
      <Modal 
        isOpen={showAddModal} 
        onClose={() => {
          setShowAddModal(false);
          setFormData({});
          setSelectedRecord(null);
        }} 
        size="lg"
        isCentered
      >
        <ModalOverlay />
        <ModalContent bg="white">
          <ModalHeader>
            {selectedRecord ? 'Edit Student Data' : 'Add New Student Data'}
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Alert status="info" mb={4} fontSize="sm">
              <AlertIcon />
              Data will only be saved for fields you have consented to share.
            </Alert>
            
            {DPV_FIELDS.map(field => renderInputField(field, true))}
          </ModalBody>
          <ModalFooter>
            <HStack spacing={3}>
              <Button 
                variant="ghost" 
                onClick={() => {
                  setShowAddModal(false);
                  setFormData({});
                  setSelectedRecord(null);
                }}
              >
                Cancel
              </Button>
              <Button 
                onClick={saveStudentRecord} 
                colorScheme="teal"
                isLoading={loading}
              >
                {selectedRecord ? 'Update' : 'Save'}
              </Button>
            </HStack>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* DETAIL MODAL */}
      <Modal 
        isOpen={showDetailModal} 
        onClose={() => {
          setShowDetailModal(false);
          setSelectedRecord(null);
          setIsEditing(false);
        }} 
        size="lg"
        isCentered
      >
        <ModalOverlay />
        <ModalContent bg="white">
          <ModalHeader>
            <Flex justify="space-between" align="center">
              <Text>Student Details</Text>
              {selectedRecord && (
                <HStack spacing={2}>
                  {!isEditing ? (
                    <>
                      <Tooltip label="Edit">
                        <IconButton
                          aria-label="Edit"
                          icon={<EditIcon />}
                          size="sm"
                          variant="outline"
                          colorScheme="blue"
                          onClick={handleEditFromDetail}
                        />
                      </Tooltip>
                      <Tooltip label="Delete">
                        <IconButton
                          aria-label="Delete"
                          icon={<DeleteIcon />}
                          size="sm"
                          variant="outline"
                          colorScheme="red"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (selectedRecord?.id) {
                              handleDeleteRecord(selectedRecord.id);
                            }
                          }}
                        />
                      </Tooltip>
                    </>
                  ) : (
                    <HStack spacing={2}>
                      <Button size="xs" onClick={() => setIsEditing(false)} variant="ghost">
                        Cancel
                      </Button>
                      <Button size="xs" onClick={saveStudentRecord} colorScheme="teal" isLoading={loading}>
                        Save Changes
                      </Button>
                    </HStack>
                  )}
                </HStack>
              )}
            </Flex>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {selectedRecord && (
              <VStack align="stretch" spacing={4}>
                {/* Metadata */}
                <Box p={3} bg="gray.50" borderRadius="md">
                  <Text fontSize="xs" color="gray.600">Record Metadata</Text>
                  <Text fontSize="sm">
                    Created: {new Date(selectedRecord.createdAt).toLocaleString()}
                  </Text>
                  {selectedRecord.updatedAt && (
                    <Text fontSize="sm">
                      Updated: {new Date(selectedRecord.updatedAt).toLocaleString()}
                    </Text>
                  )}
                </Box>

                {/* Fields */}
                <VStack align="stretch" spacing={2}>
                  {DPV_FIELDS.map(field => renderInputField(field, isEditing))}
                </VStack>

                {/* Consent Notice */}
                {!violationMode && (
                  <Alert status="warning" fontSize="xs">
                    <AlertIcon boxSize={3} />
                    Fields marked with consent restrictions require explicit permission to view or edit.
                  </Alert>
                )}
              </VStack>
            )}
          </ModalBody>
          <ModalFooter>
            <Button 
              variant="ghost" 
              onClick={() => {
                setShowDetailModal(false);
                setSelectedRecord(null);
                setIsEditing(false);
              }}
            >
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* CONSENT MODAL */}
      <Modal isOpen={showConsent} onClose={() => {}} isCentered closeOnOverlayClick={false}>
        <ModalOverlay />
        <ModalContent bg="white">
          <ModalHeader>Data Access Permissions</ModalHeader>
          <ModalCloseButton isDisabled />
          <ModalBody>
            <Text mb={4} fontSize="sm" color="gray.600">
              Select which personal data fields you consent to store and process. 
              You can change these preferences anytime.
            </Text>
            
            <VStack align="stretch" spacing={3}>
              {DPV_FIELDS.map(field => (
                <Box key={field.key} p={3} borderWidth="1px" borderRadius="md">
                  <Checkbox
                    isChecked={draftConsent[field.key] ?? false}
                    onChange={(e) =>
                      setDraftConsent(p => ({ ...p, [field.key]: e.target.checked }))
                    }
                    colorScheme="teal"
                    size="lg"
                  >
                    <VStack align="start" spacing={0} ml={2}>
                      <Text fontWeight="medium">{field.label}</Text>
                      <Text fontSize="xs" color="gray.500">
                        Category: {field.dpvCategory.split('#').pop()}
                      </Text>
                    </VStack>
                  </Checkbox>
                </Box>
              ))}
            </VStack>

            <Alert status="info" mt={4} fontSize="xs">
              <AlertIcon />
              Your consent preferences are stored locally and used to control data visibility.
            </Alert>
          </ModalBody>
          <ModalFooter>
            <Button
              colorScheme="teal"
              onClick={handleConsentSave}
              minWidth="120px"
            >
              Continue
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
}